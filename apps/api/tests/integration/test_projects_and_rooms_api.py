from uuid import uuid4

from httpx import AsyncClient

from tests.integration.conftest import Services
from tests.specs import load_fixture

OWNER = {"X-Owner-Id": "owner-1"}


async def _project(client: AsyncClient, name: str = "HQ") -> str:
    response = await client.post("/projects", json={"name": name}, headers=OWNER)
    assert response.status_code == 201, response.text
    project_id: str = response.json()["id"]
    return project_id


async def test_create_and_list_projects_with_cursor(client: AsyncClient) -> None:
    for index in range(3):
        await _project(client, f"p{index}")
    await client.post("/projects", json={"name": "x"}, headers={"X-Owner-Id": "other"})

    first = (await client.get("/projects", params={"limit": 2}, headers=OWNER)).json()
    second = (
        await client.get(
            "/projects", params={"limit": 2, "cursor": first["nextCursor"]}, headers=OWNER
        )
    ).json()

    assert [p["name"] for p in first["items"]] == ["p2", "p1"]
    assert [p["name"] for p in second["items"]] == ["p0"]
    assert second["nextCursor"] is None
    assert first["items"][0]["ownerId"] == "owner-1"
    assert first["items"][0]["roomCount"] == 0


async def test_owner_header_is_required(client: AsyncClient) -> None:
    response = await client.get("/projects")

    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"


async def test_bad_cursor_is_a_readable_error(client: AsyncClient) -> None:
    response = await client.get("/projects", params={"cursor": "garbage"}, headers=OWNER)

    assert response.status_code == 422
    assert response.json() == {
        "code": "invalid_cursor",
        "message": "The pagination cursor is malformed",
    }


async def test_room_lifecycle(client: AsyncClient) -> None:
    project_id = await _project(client)

    created = await client.post(f"/projects/{project_id}/rooms", json={"name": "Lobby"})
    room = created.json()
    assert created.status_code == 201
    assert room["status"] == "draft"
    assert room["spec"] is None
    assert room["deviceCount"] == 0
    assert room["cableLength"] == 0

    spec = load_fixture("valid/rectangular-room.json")
    patched = await client.patch(f"/rooms/{room['id']}/spec", json=spec)
    assert patched.status_code == 200, patched.text
    assert patched.json()["spec"]["walls"][0]["id"] == "w1"

    fetched = (await client.get(f"/rooms/{room['id']}")).json()
    assert fetched["spec"] == patched.json()["spec"]
    assert "modelUrl" not in fetched

    listed = (await client.get(f"/projects/{project_id}/rooms")).json()
    assert [r["id"] for r in listed["items"]] == [room["id"]]

    project = (await client.get(f"/projects/{project_id}")).json()
    assert project["roomCount"] == 1


async def test_invalid_spec_is_rejected(client: AsyncClient) -> None:
    project_id = await _project(client)
    room = (await client.post(f"/projects/{project_id}/rooms", json={"name": "A"})).json()

    response = await client.patch(
        f"/rooms/{room['id']}/spec", json=load_fixture("semantic-invalid/unknown-wall.json")
    )

    assert response.status_code == 422
    assert "unknown walls" in response.json()["message"]


async def test_missing_resources_use_the_error_body(client: AsyncClient) -> None:
    room_id = uuid4()

    room = await client.get(f"/rooms/{room_id}")
    project = await client.post(f"/projects/{uuid4()}/rooms", json={"name": "A"})

    assert room.status_code == 404
    assert room.json() == {"code": "room_not_found", "message": f"Room {room_id} was not found"}
    assert project.status_code == 404
    assert project.json()["code"] == "project_not_found"


async def test_analysis_is_not_available_yet(client: AsyncClient) -> None:
    response = await client.post(f"/rooms/{uuid4()}/analysis")

    assert response.status_code == 501
    assert response.json()["code"] == "not_implemented"


async def test_health(client: AsyncClient) -> None:
    assert (await client.get("/health")).json() == {"status": "ok", "workerProfiles": []}


async def test_health_reports_active_workers(client: AsyncClient, services: Services) -> None:
    services.queue.profiles = ["cpu", "cuda"]
    assert (await client.get("/health")).json() == {
        "status": "ok",
        "workerProfiles": ["cpu", "cuda"],
    }
