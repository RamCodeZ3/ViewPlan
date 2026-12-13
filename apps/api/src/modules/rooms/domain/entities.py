from dataclasses import dataclass, field
from datetime import UTC, datetime
from enum import StrEnum
from uuid import UUID, uuid4

from .errors import FurnitureNotFound, RoomFurnitureUnavailable
from .room_spec import Point, RoomObject, RoomSpec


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
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))
    updated_at: datetime = field(default_factory=lambda: datetime.now(UTC))
    furniture_catalog: tuple[RoomObject, ...] = ()

    @classmethod
    def create(cls, project_id: UUID, name: str) -> "Room":
        return cls(
            id=uuid4(),
            project_id=project_id,
            name=name,
            status=RoomStatus.DRAFT,
            spec=None,
        )

    def replace_spec(self, spec: RoomSpec) -> None:
        reserved = {obj.id for obj in self.furniture_catalog}
        self.spec = (
            spec.model_copy(
                update={
                    "objects": [
                        obj.model_copy(update={"id": str(uuid4())}) if obj.id in reserved else obj
                        for obj in spec.objects
                    ]
                }
            )
            if reserved
            else spec
        )

    def _editable_spec(self) -> RoomSpec:
        if self.spec is None or self.status is RoomStatus.GENERATING:
            raise RoomFurnitureUnavailable()
        return self.spec

    def move_furniture(self, object_id: str, position: Point, rotation: float | None) -> None:
        spec = self._editable_spec()
        obj = next((item for item in spec.objects if item.id == object_id), None)
        if obj is None:
            raise FurnitureNotFound(object_id)
        moved = obj.model_copy(
            update={
                "position": position,
                "rotation": obj.rotation if rotation is None else rotation,
            }
        )
        self.spec = spec.model_copy(
            update={"objects": [moved if item.id == object_id else item for item in spec.objects]}
        )

    def set_furniture_placement(self, object_id: str, placed: bool) -> None:
        spec = self._editable_spec()
        active = next((obj for obj in spec.objects if obj.id == object_id), None)
        stored = next((obj for obj in self.furniture_catalog if obj.id == object_id), None)
        if placed and stored is not None:
            self.spec = spec.model_copy(update={"objects": [*spec.objects, stored]})
            self.furniture_catalog = tuple(
                obj for obj in self.furniture_catalog if obj.id != object_id
            )
        elif not placed and active is not None:
            self.spec = spec.model_copy(
                update={"objects": [obj for obj in spec.objects if obj.id != object_id]}
            )
            self.furniture_catalog = (*self.furniture_catalog, active)
        elif active is None and stored is None:
            raise FurnitureNotFound(object_id)

    def start_generation(self) -> None:
        self.status = RoomStatus.GENERATING

    def complete_generation(self) -> None:
        self.status = RoomStatus.READY

    def fail_generation(self) -> None:
        self.status = RoomStatus.READY if self.spec else RoomStatus.FAILED
