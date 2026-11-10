from uuid import uuid4

import pytest

from modules.generation.application.pipeline import (
    InterpretGeneration,
)
from modules.generation.application.tracking import GenerationTracker
from modules.generation.domain.entities import (
    Generation,
    GenerationKind,
    GenerationStatus,
    ReferenceMeasure,
    RoomIntent,
)
from modules.generation.domain.errors import InterpretationFailed
from tests.fakes import (
    FakeAiProvider,
    FakeEventBus,
    FakeGenerationRepository,
    FakeRoomGateway,
    FakeStorage,
    FakeUnitOfWork,
)
from tests.specs import sample_spec

REFERENCE = ReferenceMeasure(description="door width", meters=0.9)


class Harness:
    def __init__(self, ai_result: object = None) -> None:
        self.room_id = uuid4()
        self.rooms = FakeRoomGateway()
        self.rooms.add_room(self.room_id)
        self.storage = FakeStorage()
        self.events = FakeEventBus()
        self.generations = FakeGenerationRepository()
        self.tracker = GenerationTracker(self.generations, FakeUnitOfWork(), self.events)
        self.ai = FakeAiProvider(ai_result if ai_result is not None else sample_spec())  # type: ignore[arg-type]

    async def generation(self, review: bool = False, images: bool = True) -> Generation:
        keys = [f"rooms/{self.room_id}/img/00.png"] if images else []
        for key in keys:
            await self.storage.put(key, b"png", "image/png")
        generation = Generation.create(
            self.room_id, "notes", keys, REFERENCE if images else None, review
        )
        await self.generations.add(generation)
        return generation

    def interpret(self) -> InterpretGeneration:
        return InterpretGeneration(self.ai, self.rooms, self.storage, self.tracker)

    def status(self, generation: Generation) -> GenerationStatus:
        return self.generations.items[generation.id].status


async def test_interpretation_stores_spec_and_completes() -> None:
    h = Harness()
    generation = await h.generation()

    completed = await h.interpret().execute(generation.id)

    assert completed is True
    assert h.rooms.specs[h.room_id] == sample_spec()
    images, prompt, reference = h.ai.calls[0]
    assert images[0].content_type == "image/png"
    assert (prompt, reference) == ("notes", REFERENCE)
    assert h.status(generation) is GenerationStatus.COMPLETED
    assert h.rooms.statuses[h.room_id] == "ready"
    assert h.events.statuses() == ["interpreting", "completed"]


async def test_interpretation_with_review_pauses() -> None:
    h = Harness()
    generation = await h.generation(review=True)

    completed = await h.interpret().execute(generation.id)

    assert completed is False
    assert h.status(generation) is GenerationStatus.AWAITING_REVIEW
    assert h.events.statuses() == ["interpreting", "awaiting_review"]


async def test_interpretation_failure_marks_generation_and_room_failed() -> None:
    h = Harness(ai_result=InterpretationFailed("The photos are too dark"))
    generation = await h.generation()

    completed = await h.interpret().execute(generation.id)

    stored = h.generations.items[generation.id]
    assert completed is False
    assert stored.status is GenerationStatus.FAILED
    assert stored.error == "The photos are too dark"
    assert stored.finished_at is not None
    assert h.rooms.statuses[h.room_id] == "failed"
    assert h.events.statuses()[-1] == "failed"


async def test_interpretation_is_skipped_for_finished_generations() -> None:
    h = Harness()
    generation = await h.generation()
    await h.interpret().execute(generation.id)
    await h.interpret().execute(generation.id)

    assert await h.interpret().execute(generation.id) is False
    assert len(h.ai.calls) == 1


@pytest.mark.parametrize("with_images", [False, True])
@pytest.mark.parametrize("intent", [RoomIntent.EXTEND, RoomIntent.UPDATE])
async def test_revision_uses_current_spec_without_reference(
    with_images: bool, intent: RoomIntent
) -> None:
    h = Harness()
    current = sample_spec()
    h.rooms.specs[h.room_id] = current
    generation = await h.generation(images=with_images)
    generation.kind = GenerationKind.REVISION
    generation.intent = intent.value
    generation.reference = None
    await h.generations.save(generation)

    assert await h.interpret().execute(generation.id)
    assert h.ai.calls == []
    spec, images, prompt, actual_intent = h.ai.revisions[0]
    assert spec == current
    assert len(images) == int(with_images)
    assert prompt == "notes"
    assert actual_intent is intent


async def test_revision_without_spec_fails_readably() -> None:
    h = Harness()
    generation = await h.generation(images=False)
    generation.kind = GenerationKind.REVISION
    generation.intent = "update"
    await h.generations.save(generation)

    assert not await h.interpret().execute(generation.id)
    assert h.status(generation) is GenerationStatus.FAILED
    assert h.generations.items[generation.id].error == "The room has no spec to revise"
    assert h.ai.revisions == []


async def test_revision_provider_failure_marks_generation_failed() -> None:
    h = Harness(ai_result=InterpretationFailed("Cannot revise these walls"))
    h.rooms.specs[h.room_id] = sample_spec()
    generation = await h.generation(images=False)
    generation.kind = GenerationKind.REVISION
    generation.intent = "extend"
    await h.generations.save(generation)

    assert not await h.interpret().execute(generation.id)
    assert h.generations.items[generation.id].error == "Cannot revise these walls"
    assert h.status(generation) is GenerationStatus.FAILED


async def test_revision_with_invalid_intent_fails_readably() -> None:
    h = Harness()
    h.rooms.specs[h.room_id] = sample_spec()
    generation = await h.generation(images=False)
    generation.kind = GenerationKind.REVISION
    generation.intent = None
    await h.generations.save(generation)
    assert not await h.interpret().execute(generation.id)
    assert h.generations.items[generation.id].error == "The room revision has no valid intent"


async def test_video_frames_and_supplementary_photos_are_both_interpreted() -> None:
    h = Harness()
    generation = await h.generation()
    generation.frame_keys = ["generations/test/frames/0.jpg"]
    await h.storage.put(generation.frame_keys[0], b"frame", "image/jpeg")
    await h.generations.save(generation)
    await h.interpret().execute(generation.id)
    images, _, _ = h.ai.calls[0]
    assert [image.data for image in images] == [b"frame", b"png"]
