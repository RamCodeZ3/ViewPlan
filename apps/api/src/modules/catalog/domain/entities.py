from dataclasses import dataclass, field
from datetime import UTC, datetime
from enum import StrEnum
from typing import Any
from uuid import UUID, uuid4

from .specs import CameraSpecs, DeviceSpecs

RETIRED_CATALOG_SLUGS = frozenset({"cam-fisheye-01"})


class CatalogItemType(StrEnum):
    CAMERA = "camera"
    ENCLOSURE = "enclosure"
    CONDUIT = "conduit"
    RACK = "rack"


def validate_specs(item_type: CatalogItemType, specs: dict[str, Any]) -> dict[str, Any]:
    model = CameraSpecs if item_type is CatalogItemType.CAMERA else DeviceSpecs
    return model.model_validate(specs).model_dump(mode="json")


@dataclass(slots=True)
class CatalogItem:
    id: UUID
    slug: str
    type: CatalogItemType
    name: str
    model_key: str | None
    specs: dict[str, Any]
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))
    updated_at: datetime = field(default_factory=lambda: datetime.now(UTC))

    @property
    def retired(self) -> bool:
        return self.slug in RETIRED_CATALOG_SLUGS

    @classmethod
    def create(
        cls,
        slug: str,
        item_type: CatalogItemType,
        name: str,
        model_key: str | None,
        specs: dict[str, Any],
    ) -> "CatalogItem":
        return cls(
            id=uuid4(),
            slug=slug,
            type=item_type,
            name=name,
            model_key=model_key,
            specs=validate_specs(item_type, specs),
        )

    def update(
        self, item_type: CatalogItemType, name: str, model_key: str | None, specs: dict[str, Any]
    ) -> None:
        self.type = item_type
        self.name = name
        self.model_key = model_key
        self.specs = validate_specs(item_type, specs)
