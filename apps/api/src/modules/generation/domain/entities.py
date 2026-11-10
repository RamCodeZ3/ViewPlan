from dataclasses import dataclass, field
from datetime import UTC, datetime
from enum import StrEnum
from uuid import UUID, uuid4

from .errors import InvalidGenerationTransition


class GenerationKind(StrEnum):
    INITIAL = "initial"
    REVISION = "revision"


class RoomIntent(StrEnum):
    EXTEND = "extend"
    UPDATE = "update"
    OTHER = "other"


class GenerationStatus(StrEnum):
    QUEUED = "queued"
    EXTRACTING = "extracting"
    RECONSTRUCTING = "reconstructing"
    LABELING = "labeling"
    INTERPRETING = "interpreting"
    AWAITING_REVIEW = "awaiting_review"
    COMPLETED = "completed"
    FAILED = "failed"

    @property
    def is_terminal(self) -> bool:
        return self in {GenerationStatus.COMPLETED, GenerationStatus.FAILED}


@dataclass(frozen=True, slots=True)
class ReferenceMeasure:
    description: str
    meters: float


@dataclass(frozen=True, slots=True)
class ImageInput:
    data: bytes
    content_type: str


def _now() -> datetime:
    return datetime.now(UTC)


@dataclass(slots=True)
class Generation:
    id: UUID
    room_id: UUID
    status: GenerationStatus
    prompt: str
    image_keys: list[str]
    reference: ReferenceMeasure | None
    review_required: bool
    video_key: str | None = None
    frame_keys: list[str] = field(default_factory=list)
    profile: str | None = None
    method: str | None = None
    fallback_reason: str | None = None
    quality: dict[str, object] | None = None
    kind: GenerationKind = GenerationKind.INITIAL
    intent: str | None = None
    error: str | None = None
    started_at: datetime | None = None
    finished_at: datetime | None = None
    created_at: datetime = field(default_factory=_now)
    updated_at: datetime = field(default_factory=_now)

    @classmethod
    def create(
        cls,
        room_id: UUID,
        prompt: str,
        image_keys: list[str],
        reference: ReferenceMeasure | None,
        review_required: bool,
        generation_id: UUID | None = None,
        kind: GenerationKind = GenerationKind.INITIAL,
        intent: str | None = None,
    ) -> "Generation":
        return cls(
            id=generation_id or uuid4(),
            room_id=room_id,
            status=GenerationStatus.QUEUED,
            prompt=prompt,
            image_keys=image_keys,
            reference=reference,
            review_required=review_required,
            kind=kind,
            intent=intent,
        )

    @property
    def needs_interpretation(self) -> bool:
        return (
            bool(self.video_key or self.frame_keys or self.image_keys)
            or self.kind is GenerationKind.REVISION
        )

    def _transition(self, allowed: set[GenerationStatus], target: GenerationStatus) -> None:
        if self.status not in allowed:
            raise InvalidGenerationTransition(self.id, self.status, target)
        self.status = target

    def begin_extraction(self) -> None:
        self._transition(
            {GenerationStatus.QUEUED, GenerationStatus.EXTRACTING}, GenerationStatus.EXTRACTING
        )
        self.started_at = self.started_at or _now()

    def begin_reconstruction(self) -> None:
        self._transition(
            {GenerationStatus.QUEUED, GenerationStatus.EXTRACTING, GenerationStatus.RECONSTRUCTING},
            GenerationStatus.RECONSTRUCTING,
        )
        self.started_at = self.started_at or _now()

    def begin_labeling(self) -> None:
        self._transition(
            {GenerationStatus.RECONSTRUCTING, GenerationStatus.LABELING}, GenerationStatus.LABELING
        )

    def finish_labeling(self) -> None:
        self._transition({GenerationStatus.LABELING}, GenerationStatus.AWAITING_REVIEW)

    def begin_interpretation(self) -> None:
        self._transition(
            {
                GenerationStatus.QUEUED,
                GenerationStatus.EXTRACTING,
                GenerationStatus.RECONSTRUCTING,
                GenerationStatus.LABELING,
                GenerationStatus.INTERPRETING,
            },
            GenerationStatus.INTERPRETING,
        )
        self.started_at = self.started_at or _now()

    def finish_interpretation(self) -> None:
        if self.review_required:
            self._transition({GenerationStatus.INTERPRETING}, GenerationStatus.AWAITING_REVIEW)

    def approve(self) -> None:
        self._transition({GenerationStatus.AWAITING_REVIEW}, GenerationStatus.COMPLETED)
        self.finished_at = _now()

    def complete(self) -> None:
        self._transition(
            {GenerationStatus.QUEUED, GenerationStatus.INTERPRETING}, GenerationStatus.COMPLETED
        )
        self.started_at = self.started_at or _now()
        self.finished_at = _now()

    def fail(self, error: str) -> None:
        if self.status.is_terminal:
            raise InvalidGenerationTransition(self.id, self.status, GenerationStatus.FAILED)
        self.status = GenerationStatus.FAILED
        self.error = error
        self.finished_at = _now()
