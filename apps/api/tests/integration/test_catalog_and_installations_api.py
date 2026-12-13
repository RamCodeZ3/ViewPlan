from typing import Any

import pytest
from httpx import AsyncClient

from core.database import SqlAlchemyUnitOfWork, get_session_factory
from modules.catalog.application.commands import UpsertCatalogItemCommand
from modules.catalog.application.use_cases import UpsertCatalogItem
from modules.catalog.domain.entities import CatalogItemType
from modules.catalog.infrastructure.repository import SqlAlchemyCatalogRepository

CAMERA_SPECS = {"horizontalFov": 100, "verticalFov": 56, "range": 15, "size": [0.12, 0.09, 0.12]}

SCENE: dict[str, Any] = {
    "devices": [
        {"id": "c1", "catalogId": "cam-dome-01", "position": [1, 2.4, 0.1], "rotation": [0, 90, 0]},
        {"id": "box1", "catalogId": "box-junction-01", "position": [1, 2.6, 0]},
    ],
    "cables": [{"id": "k1", "from": "c1", "to": "box1", "path": [[1, 2.4, 0.1], [1, 2.6, 0]]}],
}


async def _seed_catalog() -> None:
    async with get_session_factory()() as session:
        upsert = UpsertCatalogItem(
            SqlAlchemyCatalogRepository(session), SqlAlchemyUnitOfWork(session)
        )
        await upsert.execute(
            UpsertCatalogItemCommand(
                "cam-dome-01", CatalogItemType.CAMERA, "Dome", "catalog/dome.glb", CAMERA_SPECS
            )
        )
        await upsert.execute(
            UpsertCatalogItemCommand(
                "box-junction-01",
                CatalogItemType.ENCLOSURE,
                "Box",
                None,
                {"size": [0.1, 0.1, 0.06]},
            )
        )


async def _room(client: AsyncClient) -> str:
    project = (
        await client.post("/projects", json={"name": "HQ"}, headers={"X-Owner-Id": "o"})
    ).json()
    room = (await client.post(f"/projects/{project['id']}/rooms", json={"name": "A"})).json()
    room_id: str = room["id"]
    return room_id


async def test_catalog_lists_items_with_model_urls(client: AsyncClient) -> None:
    await _seed_catalog()

    cameras = (await client.get("/catalog", params={"type": "camera"})).json()
    everything = (await client.get("/catalog")).json()

    assert [item["slug"] for item in cameras["items"]] == ["cam-dome-01"]
    assert cameras["items"][0]["modelUrl"] == "https://storage.test/catalog/dome.glb?expires=3600"
    assert cameras["items"][0]["specs"]["horizontalFov"] == 100
    assert {item["slug"] for item in everything["items"]} == {"cam-dome-01", "box-junction-01"}


async def test_retired_camera_is_hidden_and_existing_installations_can_save(
    client: AsyncClient,
) -> None:
    await _seed_catalog()
    slug = "cam-fisheye-01"
    async with get_session_factory()() as session:
        await UpsertCatalogItem(
            SqlAlchemyCatalogRepository(session), SqlAlchemyUnitOfWork(session)
        ).execute(
            UpsertCatalogItemCommand(slug, CatalogItemType.CAMERA, "Fisheye", None, CAMERA_SPECS)
        )

    cameras = (await client.get("/catalog", params={"type": "camera", "limit": 1})).json()
    assert [item["slug"] for item in cameras["items"]] == ["cam-dome-01"]
    assert cameras["nextCursor"] is None
    legacy = (await client.get("/catalog", params={"includeRetired": True})).json()
    assert [item["slug"] for item in legacy["items"] if item["retired"]] == [slug]

    room_id = await _room(client)
    scene = {**SCENE, "devices": [{**SCENE["devices"][0], "catalogId": slug}, SCENE["devices"][1]]}
    for version in (0, 1):
        save = await client.put(
            f"/rooms/{room_id}/installation", json={"scene": scene, "version": version}
        )
        assert save.status_code == 200, save.text
        assert save.json()["scene"]["devices"][0]["catalogId"] == slug


async def test_installation_versioned_save_and_load(client: AsyncClient) -> None:
    await _seed_catalog()
    room_id = await _room(client)

    empty = (await client.get(f"/rooms/{room_id}/installation")).json()
    assert empty["version"] == 0
    assert empty["scene"] == {"devices": [], "cables": []}

    saved = await client.put(f"/rooms/{room_id}/installation", json={"scene": SCENE, "version": 0})
    assert saved.status_code == 200, saved.text
    assert saved.json()["version"] == 1

    loaded = (await client.get(f"/rooms/{room_id}/installation")).json()
    assert loaded["scene"]["devices"][0]["catalogId"] == "cam-dome-01"
    assert loaded["scene"]["cables"][0]["from"] == "c1"

    second = await client.put(f"/rooms/{room_id}/installation", json={"scene": SCENE, "version": 1})
    assert second.json()["version"] == 2

    stale = await client.put(f"/rooms/{room_id}/installation", json={"scene": SCENE, "version": 1})
    assert stale.status_code == 409
    assert stale.json()["code"] == "stale_installation"


async def test_room_reports_device_count_and_cable_length(client: AsyncClient) -> None:
    await _seed_catalog()
    room_id = await _room(client)
    saved = await client.put(f"/rooms/{room_id}/installation", json={"scene": SCENE, "version": 0})
    assert saved.status_code == 200, saved.text

    room = (await client.get(f"/rooms/{room_id}")).json()
    listed = (await client.get(f"/projects/{room['projectId']}/rooms")).json()["items"][0]

    for payload in (room, listed):
        assert payload["deviceCount"] == 2
        assert payload["cableLength"] == pytest.approx(0.224)


async def test_concurrent_first_save_conflicts(client: AsyncClient) -> None:
    await _seed_catalog()
    room_id = await _room(client)
    body = {"scene": {"devices": [], "cables": []}, "version": 0}

    first = await client.put(f"/rooms/{room_id}/installation", json=body)
    second = await client.put(f"/rooms/{room_id}/installation", json=body)

    assert first.status_code == 200
    assert second.status_code == 409


async def test_installation_rejects_unknown_catalog_items(client: AsyncClient) -> None:
    room_id = await _room(client)

    response = await client.put(
        f"/rooms/{room_id}/installation", json={"scene": SCENE, "version": 0}
    )

    assert response.status_code == 422
    assert response.json()["code"] == "unknown_catalog_items"
