from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import Field, FiniteFloat

from shared.schemas import ApiModel

from ..domain.entities import Room, RoomInstallationSummary, RoomStatus
from ..domain.room_spec import RoomObject, RoomSpec


class CreateRoomRequest(ApiModel):
    name: str = Field(min_length=1, max_length=200)


class FurniturePoseRequest(ApiModel):
    action: Literal["move"]
    position: tuple[FiniteFloat, FiniteFloat]
    rotation: FiniteFloat | None = None


class FurniturePlacementRequest(ApiModel):
    action: Literal["remove", "restore"]


class RoomResponse(ApiModel):
    id: UUID
    project_id: UUID
    name: str
    status: RoomStatus
    spec: RoomSpec | None
    furniture_catalog: list[RoomObject] = Field(default_factory=list)
    device_count: int
    cable_length: float = Field(description="Total cable length in meters")
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_entity(
        cls,
        room: Room,
        summary: RoomInstallationSummary | None = None,
    ) -> "RoomResponse":
        summary = summary or RoomInstallationSummary()
        return cls(
            id=room.id,
            project_id=room.project_id,
            name=room.name,
            status=room.status,
            spec=room.spec,
            furniture_catalog=list(room.furniture_catalog),
            device_count=summary.device_count,
            cable_length=summary.cable_length,
            created_at=room.created_at,
            updated_at=room.updated_at,
        )
