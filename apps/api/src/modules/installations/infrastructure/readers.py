from collections.abc import Iterable
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from modules.catalog.facade import CatalogFacade
from modules.rooms.facade import RoomsFacade


class FacadeRoomReader:
    def __init__(self, session: AsyncSession) -> None:
        self._rooms = RoomsFacade(session)

    async def exists(self, room_id: UUID) -> bool:
        return await self._rooms.find(room_id) is not None


class FacadeCatalogReader:
    def __init__(self, session: AsyncSession) -> None:
        self._catalog = CatalogFacade(session)

    async def missing(self, slugs: Iterable[str]) -> set[str]:
        return await self._catalog.missing(slugs)
