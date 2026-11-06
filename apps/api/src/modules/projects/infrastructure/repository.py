from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import keyset_page, split_page
from shared.pagination import Cursor, Page, PageRequest

from ..domain.entities import Project
from .mappers import to_entity, to_model
from .models import ProjectModel


class SqlAlchemyProjectRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get(self, project_id: UUID) -> Project | None:
        model = await self._session.get(ProjectModel, project_id)
        return to_entity(model) if model else None

    async def add(self, project: Project) -> None:
        self._session.add(to_model(project))
        await self._session.flush()

    async def list_by_owner(self, owner_id: str, page: PageRequest) -> Page[Project]:
        statement = keyset_page(
            select(ProjectModel).where(ProjectModel.owner_id == owner_id), ProjectModel, page
        )
        rows = [to_entity(model) for model in (await self._session.scalars(statement)).all()]
        return split_page(rows, page.limit, lambda p: Cursor(created_at=p.created_at, id=p.id))
