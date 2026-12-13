from collections.abc import Iterable

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import keyset_page, split_page
from shared.pagination import Cursor, Page, PageRequest

from ..domain.entities import RETIRED_CATALOG_SLUGS, CatalogItem, CatalogItemType
from .mappers import apply_to_model, to_entity, to_model
from .models import CatalogItemModel


class SqlAlchemyCatalogRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_slug(self, slug: str) -> CatalogItem | None:
        model = await self._session.scalar(
            select(CatalogItemModel).where(CatalogItemModel.slug == slug)
        )
        return to_entity(model) if model else None

    async def add(self, item: CatalogItem) -> None:
        self._session.add(to_model(item))
        await self._session.flush()

    async def save(self, item: CatalogItem) -> None:
        model = await self._session.get(CatalogItemModel, item.id)
        if model is None:
            await self.add(item)
            return
        apply_to_model(item, model)
        await self._session.flush()

    async def list(
        self, item_type: CatalogItemType | None, page: PageRequest, *, include_retired: bool
    ) -> Page[CatalogItem]:
        statement = select(CatalogItemModel)
        if not include_retired:
            statement = statement.where(CatalogItemModel.slug.not_in(RETIRED_CATALOG_SLUGS))
        if item_type is not None:
            statement = statement.where(CatalogItemModel.type == item_type.value)
        models = await self._session.scalars(keyset_page(statement, CatalogItemModel, page))
        rows = [to_entity(model) for model in models.all()]
        return split_page(rows, page.limit, lambda i: Cursor(created_at=i.created_at, id=i.id))

    async def existing_slugs(self, slugs: Iterable[str]) -> set[str]:
        wanted = list(slugs)
        if not wanted:
            return set()
        result = await self._session.scalars(
            select(CatalogItemModel.slug).where(CatalogItemModel.slug.in_(wanted))
        )
        return set(result.all())
