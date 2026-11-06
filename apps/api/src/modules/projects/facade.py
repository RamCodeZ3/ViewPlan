"""Public entry point for other modules. They must not import anything else from here."""

from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from .application.use_cases import ProjectExists
from .infrastructure.repository import SqlAlchemyProjectRepository


class ProjectsFacade:
    def __init__(self, session: AsyncSession) -> None:
        self._projects = SqlAlchemyProjectRepository(session)

    async def exists(self, project_id: UUID) -> bool:
        return await ProjectExists(self._projects).execute(project_id)
