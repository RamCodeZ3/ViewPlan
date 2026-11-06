from typing import Any

import pytest

from modules.catalog.application.commands import ListCatalogQuery, UpsertCatalogItemCommand
from modules.catalog.application.use_cases import (
    FindMissingCatalogItems,
    ListCatalog,
    UpsertCatalogItem,
)
from modules.catalog.domain.entities import CatalogItemType
from modules.catalog.domain.errors import InvalidCatalogItem
from shared.pagination import PageRequest
from tests.fakes import FakeCatalogRepository, FakeUnitOfWork

CAMERA_SPECS: dict[str, Any] = {
    "horizontalFov": 100,
    "verticalFov": 56,
    "range": 15,
    "size": [0.12, 0.09, 0.12],
}


def _command(slug: str = "cam-dome-01", **overrides: Any) -> UpsertCatalogItemCommand:
    values: dict[str, Any] = {
        "slug": slug,
        "item_type": CatalogItemType.CAMERA,
        "name": "Dome 4MP",
        "model_key": "catalog/cameras/dome.glb",
        "specs": CAMERA_SPECS,
    }
    values.update(overrides)
    return UpsertCatalogItemCommand(**values)


async def test_upsert_creates_then_updates_by_slug() -> None:
    items = FakeCatalogRepository()
    upsert = UpsertCatalogItem(items, FakeUnitOfWork())

    created = await upsert.execute(_command())
    updated = await upsert.execute(_command(name="Dome 4MP v2", model_key=None))

    assert created.id == updated.id
    assert items.items["cam-dome-01"].name == "Dome 4MP v2"
    assert items.items["cam-dome-01"].model_key is None
    assert items.items["cam-dome-01"].specs["anchor"] == [0.0, 0.0, 0.0]


async def test_camera_specs_are_required_for_cameras() -> None:
    upsert = UpsertCatalogItem(FakeCatalogRepository(), FakeUnitOfWork())

    with pytest.raises(InvalidCatalogItem, match="horizontalFov"):
        await upsert.execute(_command(specs={"size": [0.1, 0.1, 0.1]}))


async def test_list_filters_by_type() -> None:
    items = FakeCatalogRepository()
    upsert = UpsertCatalogItem(items, FakeUnitOfWork())
    await upsert.execute(_command())
    await upsert.execute(
        _command(
            slug="box-1",
            item_type=CatalogItemType.ENCLOSURE,
            specs={"size": [0.1, 0.1, 0.06]},
        )
    )

    page = await ListCatalog(items).execute(
        ListCatalogQuery(item_type=CatalogItemType.ENCLOSURE, page=PageRequest())
    )

    assert [item.slug for item in page.items] == ["box-1"]


async def test_find_missing_items() -> None:
    items = FakeCatalogRepository()
    await UpsertCatalogItem(items, FakeUnitOfWork()).execute(_command())

    missing = await FindMissingCatalogItems(items).execute(["cam-dome-01", "nope"])

    assert missing == {"nope"}
