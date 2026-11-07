from datetime import datetime
from uuid import UUID

from pydantic import Field

from shared.schemas import ApiModel

from ..domain.entities import Project


class CreateProjectRequest(ApiModel):
    name: str = Field(min_length=1, max_length=200)


class ProjectResponse(ApiModel):
    id: UUID
    name: str
    owner_id: str
    room_count: int
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_entity(cls, project: Project, room_count: int = 0) -> "ProjectResponse":
        return cls(
            id=project.id,
            name=project.name,
            owner_id=project.owner_id,
            room_count=room_count,
            created_at=project.created_at,
            updated_at=project.updated_at,
        )
