from collections.abc import Iterable
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from modules.installations.facade import InstallationsFacade

from ..domain.entities import RoomInstallationSummary


class FacadeInstallationSummaryReader:
    def __init__(self, session: AsyncSession) -> None:
        self._installations = InstallationsFacade(session)

    async def summaries(self, room_ids: Iterable[UUID]) -> dict[UUID, RoomInstallationSummary]:
        found = await self._installations.summaries(room_ids)
        return {
            room_id: RoomInstallationSummary(
                device_count=summary.device_count, cable_length=summary.cable_length
            )
            for room_id, summary in found.items()
        }
