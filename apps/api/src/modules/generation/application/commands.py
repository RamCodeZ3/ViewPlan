from dataclasses import dataclass
from uuid import UUID

from modules.rooms.domain.room_spec import RoomSpec

from ..domain.entities import ImageInput, ReferenceMeasure


@dataclass(frozen=True, slots=True)
class StartGenerationCommand:
    room_id: UUID
    prompt: str
    images: list[ImageInput]
    reference: ReferenceMeasure | None
    review_required: bool
    spec: RoomSpec | None
    video: ImageInput | None = None


@dataclass(frozen=True, slots=True)
class SendAssistantMessageCommand:
    room_id: UUID
    message: str
    images: list[ImageInput]
