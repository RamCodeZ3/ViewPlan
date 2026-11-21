from datetime import datetime
from uuid import UUID

from modules.rooms.domain.room_spec import RoomSpec
from shared.schemas import ApiModel

from ..domain.entities import Generation, GenerationKind, GenerationStatus, RoomIntent


class ReferenceMeasureResponse(ApiModel):
    description: str
    meters: float


class ApproveGenerationRequest(ApiModel):
    spec: RoomSpec | None = None


class GenerationAccepted(ApiModel):
    generation_id: UUID
    status: GenerationStatus


class GenerationResponse(ApiModel):
    id: UUID
    room_id: UUID
    status: GenerationStatus
    prompt: str
    kind: GenerationKind
    intent: str | None
    method: str | None
    fallback_reason: str | None
    quality: dict[str, object] | None
    profile: str | None
    cloud_url: str | None = None
    image_count: int
    reference: ReferenceMeasureResponse | None
    review_required: bool
    error: str | None
    started_at: datetime | None
    finished_at: datetime | None
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_entity(cls, generation: Generation) -> "GenerationResponse":
        reference = generation.reference
        return cls(
            id=generation.id,
            room_id=generation.room_id,
            status=generation.status,
            prompt=generation.prompt,
            kind=generation.kind,
            intent=generation.intent,
            method=generation.method,
            fallback_reason=generation.fallback_reason,
            quality=generation.quality,
            profile=generation.profile,
            image_count=len(generation.frame_keys) + len(generation.image_keys),
            reference=(
                ReferenceMeasureResponse(description=reference.description, meters=reference.meters)
                if reference
                else None
            ),
            review_required=generation.review_required,
            error=generation.error,
            started_at=generation.started_at,
            finished_at=generation.finished_at,
            created_at=generation.created_at,
            updated_at=generation.updated_at,
        )


class AssistantReply(ApiModel):
    intent: RoomIntent
    generation_id: UUID | None
    status: GenerationStatus | None


class GenerationEvent(ApiModel):
    generation_id: UUID
    room_id: UUID
    status: GenerationStatus
    error: str | None
    updated_at: datetime
    method: str | None = None
    fallback_reason: str | None = None
