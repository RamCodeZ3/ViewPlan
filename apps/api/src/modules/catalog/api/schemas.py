from typing import Any
from uuid import UUID

from pydantic import Field

from shared.schemas import ApiModel

from ..domain.entities import CatalogItem, CatalogItemType


class CatalogItemResponse(ApiModel):
    id: UUID
    slug: str
    type: CatalogItemType
    name: str
    model_url: str | None
    specs: dict[str, Any]
    retired: bool = Field(default_factory=bool)

    @classmethod
    def from_entity(cls, item: CatalogItem, model_url: str | None) -> "CatalogItemResponse":
        return cls(
            id=item.id,
            slug=item.slug,
            type=item.type,
            name=item.name,
            model_url=model_url,
            specs=item.specs,
            retired=item.retired,
        )
