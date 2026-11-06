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
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_entity(cls, project: Project) -> "ProjectResponse":
        return cls(
            id=project.id,
            name=project.name,
            owner_id=project.owner_id,
            created_at=project.created_at,
            updated_at=project.updated_at,
        )
