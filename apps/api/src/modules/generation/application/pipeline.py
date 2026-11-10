from dataclasses import dataclass
from uuid import UUID

from modules.rooms.domain.room_spec import RoomSpec

from ..domain.entities import Generation, GenerationKind, GenerationStatus, ImageInput, RoomIntent
from ..domain.errors import InterpretationFailed
from ..domain.ports import AiProvider, ObjectStorage, RoomGateway
from ..domain.storage_keys import content_type_of
from .tracking import GenerationTracker
from .use_cases import load_generation

UNEXPECTED_FAILURE = "Generation failed because of an unexpected error. Please try again."


@dataclass(frozen=True, slots=True)
class FailGeneration:
    rooms: RoomGateway
    tracker: GenerationTracker

    async def execute(self, generation_id: UUID, error: str) -> None:
        generation = await load_generation(self.tracker.generations, generation_id)
        if generation.status.is_terminal:
            return
        generation.fail(error)
        await self.rooms.fail_generation(generation.room_id)
        await self.tracker.record(generation)


@dataclass(frozen=True, slots=True)
class InterpretGeneration:
    """Turns the uploaded images into a RoomSpec. Completes generations that need no review."""

    ai: AiProvider
    rooms: RoomGateway
    storage: ObjectStorage
    tracker: GenerationTracker

    async def execute(self, generation_id: UUID) -> bool:
        generation = await load_generation(self.tracker.generations, generation_id)
        resumable = {
            GenerationStatus.QUEUED,
            GenerationStatus.EXTRACTING,
            GenerationStatus.RECONSTRUCTING,
            GenerationStatus.LABELING,
            GenerationStatus.INTERPRETING,
        }
        if not generation.needs_interpretation or generation.status not in resumable:
            return False

        generation.method = "ai_estimate"
        generation.profile = generation.profile or "none"
        generation.begin_interpretation()
        await self.tracker.record(generation)

        try:
            spec = await self._interpret(generation)
        except InterpretationFailed as error:
            await FailGeneration(self.rooms, self.tracker).execute(generation.id, error.message)
            return False

        await self.rooms.replace_spec(generation.room_id, spec)
        generation.finish_interpretation()
        if generation.status is GenerationStatus.INTERPRETING:
            generation.complete()
            await self.rooms.complete_generation(generation.room_id)
        await self.tracker.record(generation)
        return generation.status is GenerationStatus.COMPLETED

    async def _interpret(self, generation: Generation) -> RoomSpec:
        images = [
            ImageInput(data=await self.storage.get(key), content_type=content_type_of(key))
            for key in (generation.frame_keys + generation.image_keys)
        ]
        if generation.kind is GenerationKind.REVISION:
            room = await self.rooms.find(generation.room_id)
            if room is None or room.spec is None:
                raise InterpretationFailed("The room has no spec to revise")
            if generation.intent not in {RoomIntent.EXTEND, RoomIntent.UPDATE}:
                raise InterpretationFailed("The room revision has no valid intent")
            return await self.ai.revise_room(
                room.spec, images, generation.prompt, RoomIntent(generation.intent)
            )
        assert generation.reference is not None
        prompt = generation.prompt
        if generation.quality and generation.quality.get("detectedHeight"):
            prompt += (
                f"\nDetected ceiling height hint: {generation.quality['detectedHeight']} meters."
            )
        return await self.ai.interpret_room(images, prompt, generation.reference)
