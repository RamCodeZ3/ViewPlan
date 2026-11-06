from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from modules.projects.facade import ProjectsFacade


class FacadeProjectReader:
    def __init__(self, session: AsyncSession) -> None:
        self._projects = ProjectsFacade(session)

    async def exists(self, project_id: UUID) -> bool:
        return await self._projects.exists(project_id)
