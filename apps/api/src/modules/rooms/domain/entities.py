from dataclasses import dataclass, field
from datetime import UTC, datetime
from enum import StrEnum
from uuid import UUID, uuid4

from .room_spec import RoomSpec


class RoomStatus(StrEnum):
    DRAFT = "draft"
    GENERATING = "generating"
    READY = "ready"
    FAILED = "failed"


@dataclass(frozen=True, slots=True)
class RoomInstallationSummary:
    device_count: int = 0
    cable_length: float = 0.0


@dataclass(slots=True)
class Room:
    id: UUID
    project_id: UUID
    name: str
    status: RoomStatus
    spec: RoomSpec | None
    model_key: str | None
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))
    updated_at: datetime = field(default_factory=lambda: datetime.now(UTC))

    @classmethod
    def create(cls, project_id: UUID, name: str) -> "Room":
        return cls(
            id=uuid4(),
            project_id=project_id,
            name=name,
            status=RoomStatus.DRAFT,
            spec=None,
            model_key=None,
        )

    def replace_spec(self, spec: RoomSpec) -> None:
        self.spec = spec

    def start_generation(self) -> None:
        self.status = RoomStatus.GENERATING

    def complete_generation(self, model_key: str) -> None:
        self.status = RoomStatus.READY
        self.model_key = model_key

    def fail_generation(self) -> None:
        self.status = RoomStatus.READY if self.model_key else RoomStatus.FAILED
