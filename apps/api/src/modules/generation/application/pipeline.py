import asyncio
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import UUID

from modules.rooms.domain.room_spec import RoomSpec

from ..domain.entities import Generation, GenerationKind, GenerationStatus, ImageInput, RoomIntent
from ..domain.errors import InterpretationFailed, RoomBuildFailed
from ..domain.ports import AiProvider, ObjectStorage, RoomBuilder, RoomGateway
from ..domain.storage_keys import content_type_of, model_key, spec_key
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
    """Turns the uploaded images into a RoomSpec. Returns True when a build should follow."""

    ai: AiProvider
    rooms: RoomGateway
    storage: ObjectStorage
    tracker: GenerationTracker

    async def execute(self, generation_id: UUID) -> bool:
        generation = await load_generation(self.tracker.generations, generation_id)
        resumable = {GenerationStatus.QUEUED, GenerationStatus.INTERPRETING}
        if not generation.needs_interpretation or generation.status not in resumable:
            return False

        generation.begin_interpretation()
        await self.tracker.record(generation)

        try:
            spec = await self._interpret(generation)
        except InterpretationFailed as error:
            await FailGeneration(self.rooms, self.tracker).execute(generation.id, error.message)
            return False

        await self.rooms.replace_spec(generation.room_id, spec)
        generation.finish_interpretation()
        await self.tracker.record(generation)
        return generation.status is GenerationStatus.INTERPRETING

    async def _interpret(self, generation: Generation) -> RoomSpec:
        images = [
            ImageInput(data=await self.storage.get(key), content_type=content_type_of(key))
            for key in generation.image_keys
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
        return await self.ai.interpret_room(images, generation.prompt, generation.reference)


@dataclass(frozen=True, slots=True)
class BuildGeneration:
    builder: RoomBuilder
    rooms: RoomGateway
    storage: ObjectStorage
    tracker: GenerationTracker

    async def execute(self, generation_id: UUID) -> None:
        generation = await load_generation(self.tracker.generations, generation_id)
        if generation.status.is_terminal or generation.status is GenerationStatus.AWAITING_REVIEW:
            return

        generation.begin_build()
        await self.tracker.record(generation)

        room = await self.rooms.find(generation.room_id)
        if room is None or room.spec is None:
            await FailGeneration(self.rooms, self.tracker).execute(
                generation.id, "The room has no spec to build"
            )
            return

        try:
            glb = await self._build(room.spec)
        except RoomBuildFailed as error:
            await FailGeneration(self.rooms, self.tracker).execute(generation.id, error.message)
            return

        key = model_key(generation.room_id, generation.id)
        await self.storage.put(key, glb, "model/gltf-binary")
        await self.storage.put(
            spec_key(generation.room_id, generation.id),
            room.spec.model_dump_json(indent=2).encode(),
            "application/json",
        )
        await self.rooms.complete_generation(generation.room_id, key)
        generation.complete()
        await self.tracker.record(generation)

    async def _build(self, spec: RoomSpec) -> bytes:
        with TemporaryDirectory(prefix="room-build-") as workdir:
            output = Path(workdir) / "room.glb"
            await self.builder.build(spec, output)
            if not output.exists():
                raise RoomBuildFailed("The builder finished without producing a model")
            return await asyncio.to_thread(output.read_bytes)
