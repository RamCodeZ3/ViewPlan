from dataclasses import dataclass
from typing import Any

from shared.pagination import PageRequest

from ..domain.entities import CatalogItemType


@dataclass(frozen=True, slots=True)
class ListCatalogQuery:
    item_type: CatalogItemType | None
    page: PageRequest
    include_retired: bool = False


@dataclass(frozen=True, slots=True)
class UpsertCatalogItemCommand:
    slug: str
    item_type: CatalogItemType
    name: str
    model_key: str | None
    specs: dict[str, Any]
