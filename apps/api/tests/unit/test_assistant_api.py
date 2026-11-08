from collections.abc import AsyncIterator
from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient

from core.config import get_settings
from main import create_app
from modules.generation.api.dependencies import get_send_assistant_message
from modules.generation.domain.entities import GenerationKind, RoomIntent
from tests.unit.test_assistant import Harness


@pytest.fixture
async def assistant_client() -> AsyncIterator[tuple[AsyncClient, Harness]]:
    h = Harness()
    app = create_app(with_lifespan=False)
    app.dependency_overrides[get_send_assistant_message] = lambda: h.use_case
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test/api/v1"
    ) as client:
        yield client, h


async def test_multipart_assistant_contract(assistant_client: tuple[AsyncClient, Harness]) -> None:
    client, h = assistant_client
    response = await client.post(
        f"/rooms/{h.room_id}/assistant/messages",
        data={"message": "fix the wall"},
        files=[("images", ("room.png", b"png", "image/png"))],
    )
    assert response.status_code == 200, response.text
    generation = next(iter(h.generations.items.values()))
    assert response.json() == {
        "intent": "update",
        "generationId": str(generation.id),
        "status": "queued",
    }
    assert generation.kind is GenerationKind.REVISION
    assert len(generation.image_keys) == 1
    assert h.classifier.messages == ["fix the wall"]


async def test_text_only_other_contract(assistant_client: tuple[AsyncClient, Harness]) -> None:
    client, h = assistant_client
    h.classifier.intent = RoomIntent.OTHER
    h.rooms.specs[h.room_id] = None
    response = await client.post(
        f"/rooms/{h.room_id}/assistant/messages",
        data={"message": "hola"},
    )
    assert response.status_code == 200
    assert response.json() == {"intent": "other", "generationId": None, "status": None}
    assert h.queue.interpretations == []


@pytest.mark.parametrize("message", [None, "", "x" * 2001])
async def test_message_validation(
    assistant_client: tuple[AsyncClient, Harness], message: str | None
) -> None:
    client, h = assistant_client
    response = await client.post(
        f"/rooms/{h.room_id}/assistant/messages",
        data={} if message is None else {"message": message},
    )
    assert response.status_code == 422
    assert h.classifier.messages == []


async def test_room_error_contract(assistant_client: tuple[AsyncClient, Harness]) -> None:
    client, _ = assistant_client
    room_id = uuid4()
    response = await client.post(
        f"/rooms/{room_id}/assistant/messages",
        data={"message": "fix wall"},
    )
    assert response.status_code == 404
    assert response.json() == {
        "code": "room_not_found",
        "message": f"Room {room_id} was not found",
    }


async def test_spec_error_contract(assistant_client: tuple[AsyncClient, Harness]) -> None:
    client, h = assistant_client
    h.rooms.specs[h.room_id] = None
    response = await client.post(
        f"/rooms/{h.room_id}/assistant/messages",
        data={"message": "fix wall"},
    )
    assert response.status_code == 409
    assert response.json()["code"] == "room_has_no_spec"


async def test_reuses_upload_limits(
    assistant_client: tuple[AsyncClient, Harness], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(get_settings(), "max_image_bytes", 2)
    client, h = assistant_client
    response = await client.post(
        f"/rooms/{h.room_id}/assistant/messages",
        data={"message": "fix wall"},
        files=[("images", ("room.png", b"large", "image/png"))],
    )
    assert response.status_code == 422
    assert response.json()["code"] == "invalid_upload"
    assert h.queue.interpretations == []
