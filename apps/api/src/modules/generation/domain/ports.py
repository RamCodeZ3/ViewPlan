from dataclasses import dataclass
from typing import Protocol
from uuid import UUID

from modules.rooms.domain.room_spec import RoomSpec

from .detections import FrameDetections, MeasuredBox
from .entities import Generation, ImageInput, ReferenceMeasure, RoomIntent
from .reconstruction import Reconstruction


class IntentClassifier(Protocol):
    def classify(self, message: str) -> RoomIntent: ...


class AiProvider(Protocol):
    async def revise_room(
        self, spec: RoomSpec, images: list[ImageInput], instruction: str, intent: RoomIntent
    ) -> RoomSpec: ...

    async def interpret_room(
        self,
        images: list[ImageInput],
        prompt: str,
        reference: ReferenceMeasure,
    ) -> RoomSpec: ...


class ObjectStorage(Protocol):
    async def put(self, key: str, data: bytes, content_type: str) -> None: ...

    async def get(self, key: str) -> bytes: ...

    async def presigned_url(self, key: str, expires_in: int = 3600) -> str: ...


class GenerationReader(Protocol):
    async def get(self, generation_id: UUID) -> Generation | None: ...


class LatestGenerationReader(Protocol):
    async def latest_for_room(self, room_id: UUID) -> Generation | None: ...


class GenerationRepository(GenerationReader, Protocol):
    async def add(self, generation: Generation) -> None: ...

    async def save(self, generation: Generation) -> None: ...


@dataclass(frozen=True, slots=True)
class RoomSnapshot:
    id: UUID
    spec: RoomSpec | None


class RoomGateway(Protocol):
    async def find(self, room_id: UUID) -> RoomSnapshot | None: ...

    async def replace_spec(self, room_id: UUID, spec: RoomSpec) -> None: ...

    async def start_generation(self, room_id: UUID) -> None: ...

    async def complete_generation(self, room_id: UUID) -> None: ...

    async def fail_generation(self, room_id: UUID) -> None: ...


class JobQueue(Protocol):
    async def enqueue_interpretation(self, generation_id: UUID) -> None: ...


class ReconstructionQueue(Protocol):
    async def active_profiles(self) -> list[str]: ...

    async def enqueue_reconstruction(self, generation_id: UUID, profile: str) -> None: ...


class SceneReconstructor(Protocol):
    async def reconstruct(self, frames: list[ImageInput]) -> Reconstruction: ...


class ObjectLabeler(Protocol):
    async def label(
        self, frames: list[ImageInput], categories: list[str]
    ) -> list[FrameDetections]: ...


class MeasuredBoxLabeler(Protocol):
    async def name_boxes(
        self, frames: list[ImageInput], boxes: list[MeasuredBox], categories: list[str]
    ) -> list[str]: ...
