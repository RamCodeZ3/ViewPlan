import json
from collections.abc import Iterator
from uuid import UUID, uuid4

import pytest
from httpx import AsyncClient

from core import config
from core.database import SqlAlchemyUnitOfWork, get_session_factory
from modules.generation.application.pipeline import InterpretGeneration
from modules.generation.application.tracking import GenerationTracker
from modules.generation.infrastructure.repository import SqlAlchemyGenerationRepository
from modules.generation.infrastructure.room_gateway import FacadeRoomGateway
from tests.fakes import FakeAiProvider
from tests.integration.conftest import Services
from tests.specs import load_fixture, sample_spec

JPEG = ("room.jpg", b"\xff\xd8\xff\xe0fake", "image/jpeg")


async def _room(client: AsyncClient) -> str:
    project = (
        await client.post("/projects", json={"name": "HQ"}, headers={"X-Owner-Id": "o"})
    ).json()
    room = (await client.post(f"/projects/{project['id']}/rooms", json={"name": "Lobby"})).json()
    room_id: str = room["id"]
    return room_id


@pytest.fixture
def ai_enabled(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    config.get_settings.cache_clear()
    yield
    monkeypatch.delenv("GEMINI_API_KEY")
    config.get_settings.cache_clear()


@pytest.fixture
def ai_disabled(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    # Ignore the developer's .env so a locally configured key cannot leak into the test.
    monkeypatch.setitem(config.Settings.model_config, "env_file", None)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    config.get_settings.cache_clear()
    yield
    monkeypatch.undo()
    config.get_settings.cache_clear()


async def _run_pipeline(generation_id: UUID, services: Services) -> None:
    async with get_session_factory()() as session:
        tracker = GenerationTracker(
            SqlAlchemyGenerationRepository(session), SqlAlchemyUnitOfWork(session), services.events
        )
        rooms = FacadeRoomGateway(session)
        await InterpretGeneration(
            FakeAiProvider(sample_spec()), rooms, services.storage, tracker
        ).execute(generation_id)


async def test_image_generation_end_to_end(
    client: AsyncClient, services: Services, ai_enabled: None
) -> None:
    room_id = await _room(client)

    accepted = await client.post(
        f"/rooms/{room_id}/generations",
        files=[("images", JPEG)],
        data={"prompt": "Small office", "referenceDescription": "door", "referenceMeters": "0.9"},
    )
    assert accepted.status_code == 202, accepted.text
    generation_id = UUID(accepted.json()["generationId"])
    assert services.queue.interpretations == [generation_id]
    assert (await client.get(f"/rooms/{room_id}")).json()["status"] == "generating"

    await _run_pipeline(generation_id, services)

    generation = (await client.get(f"/generations/{generation_id}")).json()
    assert generation["status"] == "completed"
    assert generation["imageCount"] == 1
    assert generation["method"] == "ai_estimate"
    assert generation["profile"] == "none"
    assert generation["fallbackReason"] is None
    assert generation["quality"] is None
    assert generation["cloudUrl"] is None
    assert generation["reference"] == {"description": "door", "meters": 0.9}
    room = (await client.get(f"/rooms/{room_id}")).json()
    assert room["status"] == "ready"
    assert "modelUrl" not in room
    assert room["spec"]["walls"][0]["id"] == "w1"


async def test_review_flow_waits_for_approval(
    client: AsyncClient, services: Services, ai_enabled: None
) -> None:
    room_id = await _room(client)
    accepted = await client.post(
        f"/rooms/{room_id}/generations",
        files=[("images", JPEG)],
        data={"referenceDescription": "door", "referenceMeters": "0.9", "review": "true"},
    )
    generation_id = UUID(accepted.json()["generationId"])

    await _run_pipeline(generation_id, services)
    paused = (await client.get(f"/generations/{generation_id}")).json()
    assert paused["status"] == "awaiting_review"

    edited = load_fixture("valid/minimal-triangle.json")
    assert (await client.patch(f"/rooms/{room_id}/spec", json=edited)).status_code == 200
    approved = await client.post(f"/generations/{generation_id}/approve")
    assert approved.json()["status"] == "completed"
    assert (await client.get(f"/rooms/{room_id}")).json()["status"] == "ready"

    again = await client.post(f"/generations/{generation_id}/approve")
    assert again.status_code == 409
    assert again.json()["code"] == "invalid_generation_state"


async def test_approve_accepts_an_edited_spec(
    client: AsyncClient, services: Services, ai_enabled: None
) -> None:
    room_id = await _room(client)
    accepted = await client.post(
        f"/rooms/{room_id}/generations",
        files=[("images", JPEG)],
        data={"referenceDescription": "door", "referenceMeters": "0.9", "review": "true"},
    )
    generation_id = UUID(accepted.json()["generationId"])
    await _run_pipeline(generation_id, services)

    edited = load_fixture("valid/minimal-triangle.json")
    approved = await client.post(f"/generations/{generation_id}/approve", json={"spec": edited})

    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "completed"
    room = (await client.get(f"/rooms/{room_id}")).json()
    assert [wall["id"] for wall in room["spec"]["walls"]] == [w["id"] for w in edited["walls"]]


async def test_approve_rejects_an_invalid_edited_spec(
    client: AsyncClient, services: Services, ai_enabled: None
) -> None:
    room_id = await _room(client)
    accepted = await client.post(
        f"/rooms/{room_id}/generations",
        files=[("images", JPEG)],
        data={"referenceDescription": "door", "referenceMeters": "0.9", "review": "true"},
    )
    generation_id = UUID(accepted.json()["generationId"])
    await _run_pipeline(generation_id, services)

    approved = await client.post(
        f"/generations/{generation_id}/approve", json={"spec": {"version": 1, "walls": []}}
    )

    assert approved.status_code == 422
    paused = (await client.get(f"/generations/{generation_id}")).json()
    assert paused["status"] == "awaiting_review"


async def test_latest_generation_of_a_room(client: AsyncClient, services: Services) -> None:
    room_id = await _room(client)
    missing = await client.get(f"/rooms/{room_id}/generations/latest")
    assert missing.status_code == 404
    assert missing.json()["code"] == "generation_not_found"

    accepted = await client.post(
        f"/rooms/{room_id}/generations",
        data={"spec": json.dumps(load_fixture("valid/rectangular-room.json"))},
    )
    latest = await client.get(f"/rooms/{room_id}/generations/latest")

    assert latest.status_code == 200
    assert latest.json()["id"] == accepted.json()["generationId"]


async def test_spec_generation_enqueues_build(client: AsyncClient, services: Services) -> None:
    room_id = await _room(client)

    accepted = await client.post(
        f"/rooms/{room_id}/generations",
        data={"spec": json.dumps(load_fixture("valid/rectangular-room.json"))},
    )

    assert accepted.status_code == 202, accepted.text
    assert accepted.json()["status"] == "completed"
    assert (await client.get(f"/rooms/{room_id}")).json()["status"] == "ready"


@pytest.mark.parametrize(
    ("kwargs", "code"),
    [
        ({"data": {"spec": "{not json"}}, "invalid_room_spec"),
        ({"data": {}}, "invalid_generation_request"),
        ({"files": [("images", JPEG)], "data": {"referenceMeters": "1"}}, "invalid_upload"),
        (
            {
                "files": [("images", JPEG)],
                "data": {"referenceDescription": "d", "referenceMeters": "1"},
            },
            "ai_provider_unavailable",
        ),
    ],
)
async def test_bad_generation_requests(
    client: AsyncClient, kwargs: dict[str, object], code: str, ai_disabled: None
) -> None:
    room_id = await _room(client)

    response = await client.post(f"/rooms/{room_id}/generations", **kwargs)  # type: ignore[arg-type]

    assert response.status_code in {422, 400}, response.text
    assert response.json()["code"] == code


async def test_generation_for_unknown_room(client: AsyncClient) -> None:
    response = await client.post(
        f"/rooms/{uuid4()}/generations",
        data={"spec": json.dumps(load_fixture("valid/rectangular-room.json"))},
    )

    assert response.status_code == 404
    assert response.json()["code"] == "room_not_found"


async def test_events_stream_ends_on_terminal_state(
    client: AsyncClient, services: Services
) -> None:
    room_id = await _room(client)
    accepted = await client.post(
        f"/rooms/{room_id}/generations",
        data={"spec": json.dumps(load_fixture("valid/rectangular-room.json"))},
    )
    generation_id = UUID(accepted.json()["generationId"])
    async with get_session_factory()() as session:
        repository = SqlAlchemyGenerationRepository(session)
        generation = await repository.get(generation_id)
        assert generation is not None
        generation.method = "ai_estimate"
        generation.fallback_reason = "scale_mismatch"
        await repository.save(generation)
        await session.commit()
    response = await client.get(f"/generations/{generation_id}/events")

    assert response.headers["content-type"].startswith("text/event-stream")
    events = [
        json.loads(line.removeprefix("data: "))
        for line in response.text.splitlines()
        if line.startswith("data: ")
    ]
    assert [event["status"] for event in events] == ["completed"]
    assert events[0]["method"] == "ai_estimate"
    assert events[0]["fallbackReason"] == "scale_mismatch"


async def test_events_for_unknown_generation(client: AsyncClient) -> None:
    response = await client.get(f"/generations/{uuid4()}/events")

    assert response.status_code == 404
    assert response.json()["code"] == "generation_not_found"


async def test_assistant_other_is_free_without_spec_or_ai(
    client: AsyncClient, services: Services, ai_disabled: None
) -> None:
    room_id = await _room(client)
    response = await client.post(
        f"/rooms/{room_id}/assistant/messages",
        data={"message": "hola"},
        files=[("images", JPEG)],
    )
    assert response.status_code == 200, response.text
    assert response.json() == {"intent": "other", "generationId": None, "status": None}
    assert services.queue.interpretations == []
    assert services.storage.objects == {}


async def test_assistant_revision_end_to_end(
    client: AsyncClient, services: Services, ai_enabled: None
) -> None:
    room_id = await _room(client)
    await client.patch(f"/rooms/{room_id}/spec", json=sample_spec().model_dump())
    response = await client.post(
        f"/rooms/{room_id}/assistant/messages",
        data={"message": "add another room"},
        files=[("images", JPEG)],
    )
    assert response.status_code == 200, response.text
    reply = response.json()
    assert reply["intent"] == "extend"
    assert reply["status"] == "queued"
    generation_id = UUID(reply["generationId"])
    assert services.queue.interpretations == [generation_id]
    generation = (await client.get(f"/generations/{generation_id}")).json()
    assert generation["kind"] == "revision"
    assert generation["intent"] == "extend"
    assert generation["reference"] is None

    busy = await client.post(
        f"/rooms/{room_id}/assistant/messages",
        data={"message": "fix the wall"},
    )
    assert busy.status_code == 409
    assert busy.json()["code"] == "generation_in_progress"
    await _run_pipeline(generation_id, services)
    assert (await client.get(f"/generations/{generation_id}")).json()["status"] == "completed"


async def test_assistant_errors_follow_validation_order(
    client: AsyncClient, ai_disabled: None
) -> None:
    missing = await client.post(
        f"/rooms/{uuid4()}/assistant/messages",
        data={"message": "hola"},
    )
    assert missing.status_code == 404
    assert missing.json()["code"] == "room_not_found"
    room_id = await _room(client)
    no_spec = await client.post(
        f"/rooms/{room_id}/assistant/messages",
        data={"message": "fix the wall"},
    )
    assert no_spec.status_code == 409
    assert no_spec.json()["code"] == "room_has_no_spec"
    await client.patch(f"/rooms/{room_id}/spec", json=sample_spec().model_dump())
    no_ai = await client.post(
        f"/rooms/{room_id}/assistant/messages",
        data={"message": "fix the wall"},
    )
    assert no_ai.json()["code"] == "ai_provider_unavailable"


@pytest.mark.parametrize("message", [None, "", "x" * 2001])
async def test_assistant_message_length_contract(client: AsyncClient, message: str | None) -> None:
    data = {} if message is None else {"message": message}
    response = await client.post(f"/rooms/{uuid4()}/assistant/messages", data=data)
    assert response.status_code == 422


async def test_video_upload(client: AsyncClient, services: Services, ai_enabled: None) -> None:
    room_id = await _room(client)
    response = await client.post(
        f"/rooms/{room_id}/generations",
        files={"video": ("room.mov", b"video", "video/quicktime")},
        data={"referenceDescription": "door", "referenceMeters": "0.9"},
    )
    assert response.status_code == 202, response.text
    generation_id = UUID(response.json()["generationId"])
    assert services.storage.objects[f"generations/{generation_id}/video.mp4"] == (
        b"video",
        "video/quicktime",
    )
    assert services.queue.interpretations == [generation_id]


@pytest.mark.parametrize("content_type", ["video/mp4", "video/webm", "video/quicktime"])
async def test_video_needs_reference(
    client: AsyncClient, ai_enabled: None, content_type: str
) -> None:
    room_id = await _room(client)
    response = await client.post(
        f"/rooms/{room_id}/generations", files={"video": ("room", b"data", content_type)}
    )
    assert response.status_code == 422


async def test_video_size_type_and_spec_conflict(
    client: AsyncClient, ai_enabled: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    room_id = await _room(client)
    monkeypatch.setattr(config.get_settings(), "max_video_bytes", 4)
    for payload, content_type, data in [
        (b"12345", "video/mp4", {}),
        (b"", "video/mp4", {}),
        (b"123", "video/avi", {"referenceDescription": "door", "referenceMeters": "1"}),
        (b"123", "video/mp4", {"spec": sample_spec().model_dump_json()}),
    ]:
        response = await client.post(
            f"/rooms/{room_id}/generations",
            files={"video": ("room", payload, content_type)},
            data=data,
        )
        assert response.status_code == 422, response.text
