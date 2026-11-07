from collections.abc import Iterable
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from modules.rooms.facade import RoomsFacade


class FacadeRoomCounter:
    def __init__(self, session: AsyncSession) -> None:
        self._rooms = RoomsFacade(session)

    async def room_counts(self, project_ids: Iterable[UUID]) -> dict[UUID, int]:
        return await self._rooms.room_counts(project_ids)
