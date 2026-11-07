"""Public entry point for other modules. They must not import anything else from here."""

from collections.abc import Iterable
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from .application.use_cases import SummarizeInstallations
from .domain.entities import InstallationSummary
from .infrastructure.repository import SqlAlchemyInstallationRepository

__all__ = ["InstallationSummary", "InstallationsFacade"]


class InstallationsFacade:
    def __init__(self, session: AsyncSession) -> None:
        self._installations = SqlAlchemyInstallationRepository(session)

    async def summaries(self, room_ids: Iterable[UUID]) -> dict[UUID, InstallationSummary]:
        return await SummarizeInstallations(self._installations).execute(room_ids)
