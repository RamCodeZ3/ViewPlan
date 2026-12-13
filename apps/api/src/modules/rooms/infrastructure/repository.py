from collections.abc import Iterable
from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import keyset_page, split_page
from shared.pagination import Cursor, Page, PageRequest

from ..domain.entities import Room
from ..domain.errors import RoomNotFound
from .mappers import apply_to_model, to_entity, to_model
from .models import RoomModel


class SqlAlchemyRoomRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get(self, room_id: UUID, *, for_update: bool = False) -> Room | None:
        model = await self._session.get(
            RoomModel, room_id, with_for_update=for_update, populate_existing=for_update
        )
        return to_entity(model) if model else None

    async def add(self, room: Room) -> None:
        self._session.add(to_model(room))
        await self._session.flush()

    async def save(self, room: Room) -> None:
        model = await self._session.get(RoomModel, room.id)
        if model is None:
            raise RoomNotFound(room.id)
        apply_to_model(room, model)
        await self._session.flush()
        await self._session.refresh(model)
        room.updated_at = model.updated_at

    async def delete(self, room_id: UUID) -> None:
        await self._session.execute(delete(RoomModel).where(RoomModel.id == room_id))

    async def count_by_projects(self, project_ids: Iterable[UUID]) -> dict[UUID, int]:
        rows = await self._session.execute(
            select(RoomModel.project_id, func.count())
            .where(RoomModel.project_id.in_(list(project_ids)))
            .group_by(RoomModel.project_id)
        )
        return {project_id: count for project_id, count in rows.tuples()}

    async def list_by_project(self, project_id: UUID, page: PageRequest) -> Page[Room]:
        statement = keyset_page(
            select(RoomModel).where(RoomModel.project_id == project_id), RoomModel, page
        )
        rows = [to_entity(model) for model in (await self._session.scalars(statement)).all()]
        return split_page(rows, page.limit, lambda r: Cursor(created_at=r.created_at, id=r.id))
