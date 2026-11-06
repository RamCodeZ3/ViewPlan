from typing import Protocol
from uuid import UUID

from shared.pagination import Page, PageRequest

from .entities import Project


class ProjectRepository(Protocol):
    async def get(self, project_id: UUID) -> Project | None: ...

    async def add(self, project: Project) -> None: ...

    async def list_by_owner(self, owner_id: str, page: PageRequest) -> Page[Project]: ...
