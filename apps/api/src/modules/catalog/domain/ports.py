from collections.abc import Iterable
from typing import Protocol

from shared.pagination import Page, PageRequest

from .entities import CatalogItem, CatalogItemType


class CatalogRepository(Protocol):
    async def get_by_slug(self, slug: str) -> CatalogItem | None: ...

    async def add(self, item: CatalogItem) -> None: ...

    async def save(self, item: CatalogItem) -> None: ...

    async def list(
        self, item_type: CatalogItemType | None, page: PageRequest, *, include_retired: bool
    ) -> Page[CatalogItem]: ...

    async def existing_slugs(self, slugs: Iterable[str]) -> set[str]: ...


class ModelUrlSigner(Protocol):
    async def presigned_url(self, key: str, expires_in: int = 3600) -> str: ...
