from dataclasses import dataclass
from uuid import UUID

from shared.pagination import Page
from shared.types import UnitOfWork

from ..domain.entities import Project
from ..domain.errors import ProjectNotFound
from ..domain.ports import ProjectRepository
from .commands import CreateProjectCommand, ListProjectsQuery


@dataclass(frozen=True, slots=True)
class CreateProject:
    projects: ProjectRepository
    uow: UnitOfWork

    async def execute(self, command: CreateProjectCommand) -> Project:
        project = Project.create(name=command.name, owner_id=command.owner_id)
        await self.projects.add(project)
        await self.uow.commit()
        return project


@dataclass(frozen=True, slots=True)
class ListProjects:
    projects: ProjectRepository

    async def execute(self, query: ListProjectsQuery) -> Page[Project]:
        return await self.projects.list_by_owner(query.owner_id, query.page)


@dataclass(frozen=True, slots=True)
class GetProject:
    projects: ProjectRepository

    async def execute(self, project_id: UUID) -> Project:
        project = await self.projects.get(project_id)
        if project is None:
            raise ProjectNotFound(project_id)
        return project


@dataclass(frozen=True, slots=True)
class ProjectExists:
    projects: ProjectRepository

    async def execute(self, project_id: UUID) -> bool:
        return await self.projects.get(project_id) is not None
