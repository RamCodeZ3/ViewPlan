from dataclasses import dataclass
from uuid import uuid4

from ..domain.entities import Generation, GenerationKind, RoomIntent
from ..domain.errors import (
    GenerationInProgress,
    InterpretationUnavailable,
    InvalidGenerationRequest,
    RoomHasNoSpec,
    RoomNotFound,
)
from ..domain.ports import (
    IntentClassifier,
    JobQueue,
    LatestGenerationReader,
    ObjectStorage,
    RoomGateway,
)
from ..domain.storage_keys import SUPPORTED_IMAGE_TYPES, image_key
from .commands import SendAssistantMessageCommand
from .tracking import GenerationTracker


@dataclass(frozen=True, slots=True)
class AssistantResult:
    intent: RoomIntent
    generation: Generation | None = None


@dataclass(frozen=True, slots=True)
class SendAssistantMessage:
    rooms: RoomGateway
    classifier: IntentClassifier
    generations: LatestGenerationReader
    storage: ObjectStorage
    queue: JobQueue
    tracker: GenerationTracker
    interpretation_enabled: bool

    async def execute(self, command: SendAssistantMessageCommand) -> AssistantResult:
        room = await self.rooms.find(command.room_id)
        if room is None:
            raise RoomNotFound(command.room_id)
        intent = self.classifier.classify(command.message)
        if intent is RoomIntent.OTHER:
            return AssistantResult(intent)
        if room.spec is None:
            raise RoomHasNoSpec("The room has no spec to revise")
        latest = await self.generations.latest_for_room(command.room_id)
        if latest is not None and not latest.status.is_terminal:
            raise GenerationInProgress("Another generation of this room is still in progress")
        if not self.interpretation_enabled:
            raise InterpretationUnavailable("The AI provider is not configured on this server")
        unsupported = {image.content_type for image in command.images} - SUPPORTED_IMAGE_TYPES
        if unsupported:
            raise InvalidGenerationRequest(f"Unsupported image types: {sorted(unsupported)}")

        generation_id = uuid4()
        keys = []
        for index, image in enumerate(command.images):
            key = image_key(command.room_id, generation_id, index, image.content_type)
            await self.storage.put(key, image.data, image.content_type)
            keys.append(key)
        generation = Generation.create(
            room_id=command.room_id,
            prompt=command.message,
            image_keys=keys,
            reference=None,
            review_required=False,
            generation_id=generation_id,
            kind=GenerationKind.REVISION,
            intent=intent.value,
        )
        await self.tracker.generations.add(generation)
        await self.rooms.start_generation(command.room_id)
        await self.tracker.record(generation)
        await self.queue.enqueue_interpretation(generation.id)
        return AssistantResult(intent, generation)
