from datetime import datetime
from uuid import UUID

from pydantic import Field

from shared.schemas import ApiModel

from ..domain.entities import Room, RoomInstallationSummary, RoomStatus
from ..domain.room_spec import RoomSpec


class CreateRoomRequest(ApiModel):
    name: str = Field(min_length=1, max_length=200)


class RoomResponse(ApiModel):
    id: UUID
    project_id: UUID
    name: str
    status: RoomStatus
    spec: RoomSpec | None
    model_url: str | None
    device_count: int
    cable_length: float = Field(description="Total cable length in meters")
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_entity(
        cls,
        room: Room,
        model_url: str | None = None,
        summary: RoomInstallationSummary | None = None,
    ) -> "RoomResponse":
        summary = summary or RoomInstallationSummary()
        return cls(
            id=room.id,
            project_id=room.project_id,
            name=room.name,
            status=room.status,
            spec=room.spec,
            model_url=model_url,
            device_count=summary.device_count,
            cable_length=summary.cable_length,
            created_at=room.created_at,
            updated_at=room.updated_at,
        )
