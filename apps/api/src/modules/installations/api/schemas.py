from datetime import datetime
from uuid import UUID

from pydantic import Field

from shared.schemas import ApiModel

from ..domain.entities import Installation
from ..domain.scene import Scene


class SaveInstallationRequest(ApiModel):
    scene: Scene
    version: int = Field(ge=0, description="The version this scene was loaded from")


class InstallationResponse(ApiModel):
    room_id: UUID
    scene: Scene
    version: int
    updated_at: datetime | None

    @classmethod
    def from_entity(cls, installation: Installation) -> "InstallationResponse":
        return cls(
            room_id=installation.room_id,
            scene=installation.scene,
            version=installation.version,
            updated_at=installation.updated_at if installation.is_persisted else None,
        )
