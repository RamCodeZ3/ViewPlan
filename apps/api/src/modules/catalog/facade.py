"""Public entry point for other modules. They must not import anything else from here."""

from collections.abc import Iterable

from sqlalchemy.ext.asyncio import AsyncSession

from .application.use_cases import FindMissingCatalogItems
from .infrastructure.repository import SqlAlchemyCatalogRepository


class CatalogFacade:
    def __init__(self, session: AsyncSession) -> None:
        self._items = SqlAlchemyCatalogRepository(session)

    async def missing(self, slugs: Iterable[str]) -> set[str]:
        return await FindMissingCatalogItems(self._items).execute(slugs)
