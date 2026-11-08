from uuid import uuid4

import pytest

from modules.generation.application.assistant import SendAssistantMessage
from modules.generation.application.commands import SendAssistantMessageCommand
from modules.generation.application.tracking import GenerationTracker
from modules.generation.domain.entities import (
    Generation,
    GenerationKind,
    GenerationStatus,
    ImageInput,
    RoomIntent,
)
from modules.generation.domain.errors import (
    GenerationInProgress,
    InterpretationUnavailable,
    InvalidGenerationRequest,
    RoomHasNoSpec,
    RoomNotFound,
)
from tests.fakes import (
    FakeEventBus,
    FakeGenerationRepository,
    FakeIntentClassifier,
    FakeQueue,
    FakeRoomGateway,
    FakeStorage,
    FakeUnitOfWork,
)
from tests.specs import sample_spec


class Harness:
    def __init__(self, intent: RoomIntent = RoomIntent.UPDATE, enabled: bool = True) -> None:
        self.room_id = uuid4()
        self.rooms = FakeRoomGateway()
        self.rooms.add_room(self.room_id, sample_spec())
        self.generations = FakeGenerationRepository()
        self.queue = FakeQueue()
        self.storage = FakeStorage()
        self.uow = FakeUnitOfWork()
        self.events = FakeEventBus()
        self.classifier = FakeIntentClassifier(intent)
        self.use_case = SendAssistantMessage(
            self.rooms,
            self.classifier,
            self.generations,
            self.storage,
            self.queue,
            GenerationTracker(self.generations, self.uow, self.events),
            enabled,
        )

    def command(self, images: list[ImageInput] | None = None) -> SendAssistantMessageCommand:
        return SendAssistantMessageCommand(self.room_id, "instruction", images or [])


@pytest.mark.parametrize("intent", [RoomIntent.EXTEND, RoomIntent.UPDATE])
@pytest.mark.parametrize("with_images", [False, True])
async def test_revision_is_persisted_and_enqueued(intent: RoomIntent, with_images: bool) -> None:
    h = Harness(intent)
    images = [ImageInput(b"jpeg", "image/jpeg")] if with_images else []
    reply = await h.use_case.execute(h.command(images))
    generation = reply.generation
    assert generation is not None
    assert reply.intent is intent
    assert generation.kind is GenerationKind.REVISION
    assert generation.intent == intent.value
    assert generation.status is GenerationStatus.QUEUED
    assert generation.reference is None
    assert generation.needs_interpretation
    assert not generation.review_required
    assert h.queue.interpretations == [generation.id]
    assert h.queue.builds == []
    assert len(h.storage.objects) == len(images)
    assert h.uow.commits == 1
    assert h.rooms.statuses[h.room_id] == "generating"
    assert h.classifier.messages == ["instruction"]


async def test_other_returns_before_spec_active_generation_and_configuration_checks() -> None:
    h = Harness(RoomIntent.OTHER, enabled=False)
    h.rooms.specs[h.room_id] = None
    active = Generation.create(h.room_id, "", [], None, False)
    await h.generations.add(active)
    reply = await h.use_case.execute(h.command([ImageInput(b"jpeg", "image/jpeg")]))
    assert reply.intent is RoomIntent.OTHER
    assert reply.generation is None
    assert len(h.generations.items) == 1
    assert h.queue.interpretations == []
    assert h.storage.objects == {}
    assert h.uow.commits == 0


async def test_missing_room_precedes_classification() -> None:
    h = Harness(RoomIntent.OTHER, enabled=False)
    h.rooms.specs.clear()
    with pytest.raises(RoomNotFound):
        await h.use_case.execute(h.command())
    assert h.classifier.messages == []


async def test_missing_spec_precedes_configuration_and_active_generation() -> None:
    h = Harness(enabled=False)
    h.rooms.specs[h.room_id] = None
    await h.generations.add(Generation.create(h.room_id, "", [], None, False))
    with pytest.raises(RoomHasNoSpec):
        await h.use_case.execute(h.command())
    assert h.queue.interpretations == []


@pytest.mark.parametrize("status", [s for s in GenerationStatus if not s.is_terminal])
async def test_active_generation_precedes_configuration(status: GenerationStatus) -> None:
    h = Harness(enabled=False)
    generation = Generation.create(h.room_id, "", [], None, False)
    generation.status = status
    await h.generations.add(generation)
    with pytest.raises(GenerationInProgress):
        await h.use_case.execute(h.command())
    assert h.queue.interpretations == []


@pytest.mark.parametrize("status", [GenerationStatus.COMPLETED, GenerationStatus.FAILED])
async def test_terminal_generation_allows_revision(status: GenerationStatus) -> None:
    h = Harness()
    generation = Generation.create(h.room_id, "", [], None, False)
    generation.status = status
    await h.generations.add(generation)
    assert (await h.use_case.execute(h.command())).generation is not None


async def test_unconfigured_ai_has_no_side_effects() -> None:
    h = Harness(enabled=False)
    with pytest.raises(InterpretationUnavailable):
        await h.use_case.execute(h.command())
    assert h.generations.items == {}
    assert h.storage.objects == {}


async def test_unsupported_image_has_no_side_effects() -> None:
    h = Harness()
    with pytest.raises(InvalidGenerationRequest):
        await h.use_case.execute(h.command([ImageInput(b"gif", "image/gif")]))
    assert h.generations.items == {}
    assert h.storage.objects == {}
