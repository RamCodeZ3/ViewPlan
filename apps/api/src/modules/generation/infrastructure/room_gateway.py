from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from modules.rooms.domain.room_spec import RoomSpec
from modules.rooms.facade import RoomsFacade

from ..domain.ports import RoomSnapshot


class FacadeRoomGateway:
    def __init__(self, session: AsyncSession) -> None:
        self._rooms = RoomsFacade(session)

    async def find(self, room_id: UUID) -> RoomSnapshot | None:
        summary = await self._rooms.find(room_id)
        return RoomSnapshot(id=summary.id, spec=summary.spec) if summary else None

    async def replace_spec(self, room_id: UUID, spec: RoomSpec) -> None:
        await self._rooms.replace_spec(room_id, spec)

    async def start_generation(self, room_id: UUID) -> None:
        await self._rooms.start_generation(room_id)

    async def complete_generation(self, room_id: UUID, model_key: str) -> None:
        await self._rooms.complete_generation(room_id, model_key)

    async def fail_generation(self, room_id: UUID) -> None:
        await self._rooms.fail_generation(room_id)
