from dataclasses import dataclass
from uuid import UUID

from shared.pagination import PageRequest

from ..domain.room_spec import Point, RoomSpec


@dataclass(frozen=True, slots=True)
class CreateRoomCommand:
    project_id: UUID
    name: str


@dataclass(frozen=True, slots=True)
class ListRoomsQuery:
    project_id: UUID
    page: PageRequest


@dataclass(frozen=True, slots=True)
class UpdateRoomSpecCommand:
    room_id: UUID
    spec: RoomSpec


@dataclass(frozen=True, slots=True)
class CompleteRoomGenerationCommand:
    room_id: UUID


@dataclass(frozen=True, slots=True)
class FurniturePlacement:
    placed: bool


@dataclass(frozen=True, slots=True)
class FurniturePose:
    position: Point
    rotation: float | None
