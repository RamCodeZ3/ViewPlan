from uuid import UUID, uuid4

import pytest

from modules.generation.application.commands import StartGenerationCommand
from modules.generation.application.tracking import GenerationTracker
from modules.generation.application.use_cases import (
    ApproveGeneration,
    GetGeneration,
    GetLatestGeneration,
    StartGeneration,
    WatchGeneration,
)
from modules.generation.domain.entities import (
    Generation,
    GenerationStatus,
    ImageInput,
    ReferenceMeasure,
)
from modules.generation.domain.errors import (
    GenerationNotFound,
    InterpretationUnavailable,
    InvalidGenerationRequest,
    InvalidGenerationTransition,
    RoomHasNoGeneration,
    RoomNotFound,
)
from modules.generation.domain.events import generation_channel
from tests.fakes import (
    FakeEventBus,
    FakeGenerationRepository,
    FakeQueue,
    FakeRoomGateway,
    FakeStorage,
    FakeUnitOfWork,
)
from tests.specs import sample_spec

PHOTO = ImageInput(data=b"\xff\xd8photo", content_type="image/jpeg")
REFERENCE = ReferenceMeasure(description="door width", meters=0.9)


class Harness:
    def __init__(self) -> None:
        self.room_id = uuid4()
        self.rooms = FakeRoomGateway()
        self.rooms.add_room(self.room_id)
        self.storage = FakeStorage()
        self.queue = FakeQueue()
        self.events = FakeEventBus()
        self.generations = FakeGenerationRepository()
        self.uow = FakeUnitOfWork()
        self.tracker = GenerationTracker(self.generations, self.uow, self.events)

    def start(self, interpretation_enabled: bool = True) -> StartGeneration:
        return StartGeneration(
            self.rooms, self.storage, self.queue, self.tracker, interpretation_enabled
        )

    def command(self, **overrides: object) -> StartGenerationCommand:
        values: dict[str, object] = {
            "room_id": self.room_id,
            "prompt": "Open plan office",
            "images": [PHOTO],
            "reference": REFERENCE,
            "review_required": False,
            "spec": None,
        }
        values.update(overrides)
        return StartGenerationCommand(**values)  # type: ignore[arg-type]


async def test_images_are_stored_and_interpretation_is_enqueued() -> None:
    h = Harness()

    generation = await h.start().execute(h.command())

    assert generation.status is GenerationStatus.QUEUED
    assert h.queue.interpretations == [generation.id]
    assert h.queue.builds == []
    assert list(h.storage.objects) == generation.image_keys
    assert generation.image_keys[0].endswith("/images/00.jpg")
    assert h.rooms.statuses[h.room_id] == "generating"
    assert h.events.statuses() == ["queued"]
    assert h.uow.commits == 1


async def test_handwritten_spec_skips_interpretation() -> None:
    h = Harness()

    generation = await h.start(interpretation_enabled=False).execute(
        h.command(images=[], reference=None, spec=sample_spec())
    )

    assert h.queue.builds == [generation.id]
    assert h.queue.interpretations == []
    assert h.rooms.specs[h.room_id] == sample_spec()


@pytest.mark.parametrize(
    ("overrides", "message"),
    [
        ({"images": []}, "At least one image"),
        ({"reference": None}, "reference measurement"),
        ({"spec": sample_spec()}, "not both"),
        ({"images": [ImageInput(b"gif", "image/gif")]}, "Unsupported image types"),
    ],
)
async def test_invalid_requests_are_rejected(overrides: dict[str, object], message: str) -> None:
    h = Harness()

    with pytest.raises(InvalidGenerationRequest, match=message):
        await h.start().execute(h.command(**overrides))
    assert h.generations.items == {}


async def test_images_need_a_configured_ai_provider() -> None:
    h = Harness()

    with pytest.raises(InterpretationUnavailable):
        await h.start(interpretation_enabled=False).execute(h.command())


async def test_unknown_room_is_rejected() -> None:
    h = Harness()

    with pytest.raises(RoomNotFound):
        await h.start().execute(h.command(room_id=uuid4()))


async def test_get_missing_generation_raises() -> None:
    with pytest.raises(GenerationNotFound):
        await GetGeneration(FakeGenerationRepository()).execute(uuid4())


async def _awaiting_review(h: Harness) -> UUID:
    generation = Generation.create(h.room_id, "", ["k.jpg"], REFERENCE, review_required=True)
    generation.begin_interpretation()
    generation.finish_interpretation()
    await h.generations.add(generation)
    h.rooms.specs[h.room_id] = sample_spec()
    return generation.id


async def test_approve_enqueues_build() -> None:
    h = Harness()
    generation_id = await _awaiting_review(h)

    approved = await ApproveGeneration(h.rooms, h.queue, h.tracker).execute(generation_id)

    assert approved.status is GenerationStatus.QUEUED
    assert h.queue.builds == [generation_id]


async def test_approve_with_edited_spec_replaces_it_before_building() -> None:
    h = Harness()
    generation_id = await _awaiting_review(h)
    edited = sample_spec().model_copy(update={"objects": []})

    await ApproveGeneration(h.rooms, h.queue, h.tracker).execute(generation_id, edited)

    assert h.rooms.specs[h.room_id] == edited
    assert h.queue.builds == [generation_id]


async def test_approve_with_edited_spec_fills_a_missing_spec() -> None:
    h = Harness()
    generation_id = await _awaiting_review(h)
    h.rooms.specs[h.room_id] = None

    await ApproveGeneration(h.rooms, h.queue, h.tracker).execute(generation_id, sample_spec())

    assert h.rooms.specs[h.room_id] == sample_spec()


async def test_approve_in_wrong_state_keeps_the_spec() -> None:
    h = Harness()
    generation_id = await _awaiting_review(h)
    approve = ApproveGeneration(h.rooms, h.queue, h.tracker)
    await approve.execute(generation_id)
    original = h.rooms.specs[h.room_id]

    with pytest.raises(InvalidGenerationTransition):
        await approve.execute(generation_id, sample_spec().model_copy(update={"objects": []}))

    assert h.rooms.specs[h.room_id] == original


async def test_approve_twice_is_a_conflict() -> None:
    h = Harness()
    generation_id = await _awaiting_review(h)
    approve = ApproveGeneration(h.rooms, h.queue, h.tracker)
    await approve.execute(generation_id)

    with pytest.raises(InvalidGenerationTransition):
        await approve.execute(generation_id)


async def test_approve_without_spec_is_rejected() -> None:
    h = Harness()
    generation_id = await _awaiting_review(h)
    h.rooms.specs[h.room_id] = None

    with pytest.raises(InvalidGenerationRequest):
        await ApproveGeneration(h.rooms, h.queue, h.tracker).execute(generation_id)


async def test_watch_streams_until_terminal_and_recovers_lost_events() -> None:
    h = Harness()
    generation = await h.start().execute(h.command())
    channel = generation_channel(generation.id)

    async def complete_silently() -> None:
        stored = h.generations.items[generation.id]
        stored.status = GenerationStatus.COMPLETED

    h.events.scripted[channel] = [
        {"status": "interpreting", "generationId": str(generation.id)},
        None,
    ]
    received = []
    async for event in WatchGeneration(h.generations, h.events).execute(generation.id):
        received.append(event["status"] if event else None)
        if received == ["queued", "interpreting"]:
            await complete_silently()

    assert received == ["queued", "interpreting", "completed"]


async def test_watch_missing_generation_raises() -> None:
    h = Harness()

    with pytest.raises(GenerationNotFound):
        async for _ in WatchGeneration(h.generations, h.events).execute(uuid4()):
            pass


async def test_latest_generation_is_the_newest_of_the_room() -> None:
    h = Harness()
    older = await h.start().execute(h.command(images=[], reference=None, spec=sample_spec()))
    newer = await h.start().execute(h.command(images=[], reference=None, spec=sample_spec()))
    h.generations.items[older.id].created_at = newer.created_at.replace(year=2000)

    latest = await GetLatestGeneration(h.generations).execute(h.room_id)

    assert latest.id == newer.id


async def test_latest_generation_of_a_room_without_any_raises() -> None:
    with pytest.raises(RoomHasNoGeneration):
        await GetLatestGeneration(FakeGenerationRepository()).execute(uuid4())
