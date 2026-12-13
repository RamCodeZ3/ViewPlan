from collections.abc import Iterable
from dataclasses import dataclass

from pydantic import ValidationError

from shared.pagination import Page
from shared.types import UnitOfWork

from ..domain.entities import CatalogItem
from ..domain.errors import InvalidCatalogItem
from ..domain.ports import CatalogRepository
from .commands import ListCatalogQuery, UpsertCatalogItemCommand


@dataclass(frozen=True, slots=True)
class ListCatalog:
    items: CatalogRepository

    async def execute(self, query: ListCatalogQuery) -> Page[CatalogItem]:
        return await self.items.list(
            query.item_type, query.page, include_retired=query.include_retired
        )


@dataclass(frozen=True, slots=True)
class UpsertCatalogItem:
    items: CatalogRepository
    uow: UnitOfWork

    async def execute(self, command: UpsertCatalogItemCommand) -> CatalogItem:
        try:
            item = await self._apply(command)
        except ValidationError as error:
            raise InvalidCatalogItem(f"{command.slug}: {error}") from error
        await self.uow.commit()
        return item

    async def _apply(self, command: UpsertCatalogItemCommand) -> CatalogItem:
        existing = await self.items.get_by_slug(command.slug)
        if existing is None:
            item = CatalogItem.create(
                slug=command.slug,
                item_type=command.item_type,
                name=command.name,
                model_key=command.model_key,
                specs=command.specs,
            )
            await self.items.add(item)
            return item

        existing.update(command.item_type, command.name, command.model_key, command.specs)
        await self.items.save(existing)
        return existing


@dataclass(frozen=True, slots=True)
class FindMissingCatalogItems:
    items: CatalogRepository

    async def execute(self, slugs: Iterable[str]) -> set[str]:
        wanted = set(slugs)
        return wanted - await self.items.existing_slugs(wanted)
