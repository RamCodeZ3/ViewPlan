from collections.abc import AsyncIterator
from dataclasses import dataclass
from uuid import UUID, uuid4

from modules.rooms.domain.room_spec import RoomSpec
from shared.events import EventPayload, EventSubscriber

from ..domain.entities import Generation, GenerationStatus
from ..domain.errors import (
    GenerationNotFound,
    InterpretationUnavailable,
    InvalidGenerationRequest,
    RoomHasNoGeneration,
    RoomNotFound,
)
from ..domain.events import generation_channel, generation_event
from ..domain.ports import (
    GenerationReader,
    JobQueue,
    LatestGenerationReader,
    ObjectStorage,
    RoomGateway,
)
from ..domain.storage_keys import SUPPORTED_IMAGE_TYPES, image_key, video_key
from .commands import StartGenerationCommand
from .tracking import GenerationTracker


async def load_generation(generations: GenerationReader, generation_id: UUID) -> Generation:
    generation = await generations.get(generation_id)
    if generation is None:
        raise GenerationNotFound(generation_id)
    return generation


def _validate(command: StartGenerationCommand, interpretation_enabled: bool) -> None:
    if command.spec is not None:
        if command.images or command.video:
            raise InvalidGenerationRequest("Send either images or a spec, not both")
        return
    if not command.images and command.video is None:
        raise InvalidGenerationRequest("At least one image, a video or a spec is required")
    if command.reference is None:
        raise InvalidGenerationRequest("A reference measurement is required to interpret images")
    unsupported = sorted({image.content_type for image in command.images} - SUPPORTED_IMAGE_TYPES)
    if unsupported:
        raise InvalidGenerationRequest(f"Unsupported image types: {unsupported}")
    if command.video and command.video.content_type not in {
        "video/mp4",
        "video/quicktime",
        "video/webm",
    }:
        raise InvalidGenerationRequest("Unsupported video type; use mp4, mov or webm")
    if not interpretation_enabled:
        raise InterpretationUnavailable("The AI provider is not configured on this server")


@dataclass(frozen=True, slots=True)
class StartGeneration:
    rooms: RoomGateway
    storage: ObjectStorage
    queue: JobQueue
    tracker: GenerationTracker
    interpretation_enabled: bool

    async def execute(self, command: StartGenerationCommand) -> Generation:
        _validate(command, self.interpretation_enabled)
        if await self.rooms.find(command.room_id) is None:
            raise RoomNotFound(command.room_id)

        generation_id = uuid4()
        image_keys = await self._store_images(command, generation_id)
        if command.spec is not None:
            await self.rooms.replace_spec(command.room_id, command.spec)

        generation = Generation.create(
            room_id=command.room_id,
            prompt=command.prompt,
            image_keys=image_keys,
            reference=command.reference,
            review_required=command.review_required,
            generation_id=generation_id,
        )
        if command.video:
            generation.video_key = video_key(generation_id)
            await self.storage.put(
                generation.video_key, command.video.data, command.video.content_type
            )
        await self.tracker.generations.add(generation)
        await self.rooms.start_generation(command.room_id)
        if not generation.needs_interpretation:
            generation.complete()
            await self.rooms.complete_generation(generation.room_id)
        await self.tracker.record(generation)

        if generation.needs_interpretation:
            await self.queue.enqueue_interpretation(generation.id)
        return generation

    async def _store_images(
        self, command: StartGenerationCommand, generation_id: UUID
    ) -> list[str]:
        keys = []
        for index, image in enumerate(command.images):
            key = image_key(command.room_id, generation_id, index, image.content_type)
            await self.storage.put(key, image.data, image.content_type)
            keys.append(key)
        return keys


@dataclass(frozen=True, slots=True)
class GetLatestGeneration:
    generations: LatestGenerationReader

    async def execute(self, room_id: UUID) -> Generation:
        generation = await self.generations.latest_for_room(room_id)
        if generation is None:
            raise RoomHasNoGeneration(room_id)
        return generation


@dataclass(frozen=True, slots=True)
class GetGeneration:
    generations: GenerationReader

    async def execute(self, generation_id: UUID) -> Generation:
        return await load_generation(self.generations, generation_id)


@dataclass(frozen=True, slots=True)
class ApproveGeneration:
    rooms: RoomGateway
    tracker: GenerationTracker

    async def execute(self, generation_id: UUID, spec: RoomSpec | None = None) -> Generation:
        generation = await load_generation(self.tracker.generations, generation_id)
        room = await self.rooms.find(generation.room_id)
        if room is None or (room.spec is None and spec is None):
            raise InvalidGenerationRequest("The room has no spec to approve")

        generation.approve()
        if spec is not None:
            await self.rooms.replace_spec(generation.room_id, spec)
        await self.rooms.complete_generation(generation.room_id)
        await self.tracker.record(generation)
        return generation


@dataclass(frozen=True, slots=True)
class WatchGeneration:
    """Streams status events until the generation reaches a terminal state.

    It subscribes before reading the current state so no transition slips between the two,
    and re-reads the store on every idle poll to recover events lost in transit.
    Yields None on idle polls so the transport can send a keep-alive.
    """

    generations: GenerationReader
    events: EventSubscriber

    async def execute(self, generation_id: UUID) -> AsyncIterator[EventPayload | None]:
        async with self.events.subscribe(generation_channel(generation_id)) as subscription:
            last = await self._snapshot(generation_id)
            yield last
            while not _is_terminal(last):
                event = await subscription.next_event()
                if event is None:
                    refreshed = await self._snapshot(generation_id)
                    event = refreshed if refreshed != last else None
                if event is not None:
                    last = event
                yield event

    async def _snapshot(self, generation_id: UUID) -> EventPayload:
        return generation_event(await load_generation(self.generations, generation_id))


def _is_terminal(event: EventPayload) -> bool:
    return GenerationStatus(event["status"]).is_terminal
