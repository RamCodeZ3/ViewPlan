from dataclasses import dataclass, field
from datetime import UTC, datetime
from uuid import UUID, uuid4

from .scene import Scene


@dataclass(frozen=True, slots=True)
class InstallationSummary:
    room_id: UUID
    device_count: int
    cable_length: float


@dataclass(slots=True)
class Installation:
    id: UUID
    room_id: UUID
    scene: Scene
    version: int
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))
    updated_at: datetime = field(default_factory=lambda: datetime.now(UTC))

    @classmethod
    def empty(cls, room_id: UUID) -> "Installation":
        return cls(id=uuid4(), room_id=room_id, scene=Scene(), version=0)

    @property
    def is_persisted(self) -> bool:
        return self.version > 0

    def summarize(self) -> InstallationSummary:
        return InstallationSummary(
            room_id=self.room_id,
            device_count=len(self.scene.devices),
            cable_length=round(self.scene.cable_length, 3),
        )

    def replace_scene(self, scene: Scene) -> None:
        self.scene = scene
        self.version += 1
