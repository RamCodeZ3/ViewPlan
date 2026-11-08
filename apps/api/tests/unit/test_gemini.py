import json
from types import SimpleNamespace
from typing import Any

import httpx
import pytest
from google.genai import errors

from core.config import FREE_GEMINI_MODELS, Settings
from infrastructure.ai.factory import UnconfiguredAiProvider
from infrastructure.ai.gemini import GeminiRoomInterpreter
from modules.generation.domain.entities import ImageInput, ReferenceMeasure, RoomIntent
from modules.generation.domain.errors import InterpretationFailed
from tests.specs import load_fixture, sample_spec

REFERENCE = ReferenceMeasure(description="door width", meters=0.9)
IMAGE = ImageInput(data=b"\x89PNG", content_type="image/png")
VALID = json.dumps(load_fixture("valid/rectangular-room.json"))
INVALID = json.dumps(load_fixture("semantic-invalid/unknown-wall.json"))
MODELS = ("best", "middle", "worst")


def quota() -> errors.ClientError:
    return errors.ClientError(429, {"error": {"message": "Resource exhausted"}})


class FakeModels:
    """Scripted answers per model; each value is the text to return or an exception."""

    def __init__(self, answers: dict[str, list[Any]]) -> None:
        self.answers = answers
        self.requests: list[dict[str, Any]] = []

    async def generate_content(self, **request: Any) -> Any:
        self.requests.append(request)
        answer = self.answers[request["model"]].pop(0)
        if isinstance(answer, Exception):
            raise answer
        return SimpleNamespace(text=answer, prompt_feedback=None)

    def models_called(self) -> list[str]:
        return [request["model"] for request in self.requests]


def _interpreter(
    answers: dict[str, list[Any]], models: tuple[str, ...] = MODELS
) -> tuple[GeminiRoomInterpreter, FakeModels]:
    fake = FakeModels(answers)
    client = SimpleNamespace(aio=SimpleNamespace(models=fake))
    interpreter = GeminiRoomInterpreter(
        api_key="test",
        models=models,
        timeout_seconds=5,
        client=client,  # type: ignore[arg-type]
    )
    return interpreter, fake


async def _interpret(interpreter: GeminiRoomInterpreter) -> Any:
    return await interpreter.interpret_room([IMAGE], "small office", REFERENCE)


async def test_best_model_answers_first() -> None:
    interpreter, fake = _interpreter({"best": [VALID]})

    spec = await _interpret(interpreter)

    assert spec == sample_spec()
    assert fake.models_called() == ["best"]
    request = fake.requests[0]
    assert request["config"].response_mime_type == "application/json"
    prompt = request["contents"][0].parts[-1].text
    assert "door width = 0.900 m" in prompt
    assert "small office" in prompt


async def test_invalid_answer_is_repaired_on_the_same_model() -> None:
    interpreter, fake = _interpreter({"best": [INVALID, VALID]})

    assert await _interpret(interpreter) == sample_spec()
    repair = fake.requests[1]["contents"]
    assert fake.models_called() == ["best", "best"]
    assert [content.role for content in repair] == ["user", "model", "user"]
    assert "unknown walls" in repair[-1].parts[0].text


@pytest.mark.parametrize(
    "failure",
    [
        quota(),
        errors.ClientError(404, {"error": {"message": "models/best is not found"}}),
        errors.ClientError(400, {"error": {"message": "response_json_schema not supported"}}),
        errors.ServerError(503, {"error": {"message": "overloaded"}}),
        httpx.ReadTimeout("timed out"),
        "",
    ],
    ids=["quota", "not-found", "bad-request", "server-error", "timeout", "empty-answer"],
)
async def test_unusable_model_falls_back_to_the_next(failure: Any) -> None:
    interpreter, fake = _interpreter({"best": [failure], "middle": [VALID]})

    assert await _interpret(interpreter) == sample_spec()
    assert fake.models_called() == ["best", "middle"]


async def test_model_that_keeps_answering_invalid_specs_falls_back() -> None:
    interpreter, fake = _interpreter({"best": ["{}", "not json"], "middle": [VALID]})

    assert await _interpret(interpreter) == sample_spec()
    assert fake.models_called() == ["best", "best", "middle"]


async def test_fallback_walks_down_to_the_last_model() -> None:
    interpreter, fake = _interpreter({"best": [quota()], "middle": [quota()], "worst": [VALID]})

    assert await _interpret(interpreter) == sample_spec()
    assert fake.models_called() == ["best", "middle", "worst"]


@pytest.mark.parametrize(
    "error",
    [
        errors.ClientError(403, {"error": {"message": "Permission denied"}}),
        errors.ClientError(
            400, {"error": {"message": "API key not valid. Please pass a valid API key."}}
        ),
    ],
    ids=["forbidden", "invalid-key"],
)
async def test_bad_credentials_stop_the_chain(error: errors.ClientError) -> None:
    interpreter, fake = _interpreter({"best": [error], "middle": [VALID]})

    with pytest.raises(InterpretationFailed, match="credentials"):
        await _interpret(interpreter)
    assert fake.models_called() == ["best"]


async def test_all_models_out_of_quota() -> None:
    interpreter, _ = _interpreter({model: [quota()] for model in MODELS})

    with pytest.raises(InterpretationFailed, match="quota is exhausted for every configured model"):
        await _interpret(interpreter)


async def test_all_models_failing_reports_the_last_problem() -> None:
    interpreter, _ = _interpreter(
        {"best": [quota()], "middle": [errors.ServerError(500, {})], "worst": ["{}", "{}"]}
    )

    with pytest.raises(InterpretationFailed, match="valid format"):
        await _interpret(interpreter)


def test_requires_at_least_one_model() -> None:
    with pytest.raises(ValueError, match="At least one"):
        _interpreter({}, models=())


def test_default_chain_is_the_free_multimodal_models_best_first(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("GEMINI_MODELS", raising=False)
    settings = Settings(_env_file=None)

    assert settings.gemini_models == [
        "gemini-3.8-flash",
        "gemini-3.6-flash",
        "gemini-3-flash-preview",
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
        "gemini-2.5-flash-lite",
    ]
    assert tuple(settings.gemini_models) == FREE_GEMINI_MODELS


def test_chain_can_be_overridden_with_a_comma_list(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GEMINI_MODELS", "gemini-3.6-flash, gemini-2.5-flash-lite")

    settings = Settings(_env_file=None)

    assert settings.gemini_models == ["gemini-3.6-flash", "gemini-2.5-flash-lite"]


@pytest.mark.parametrize("intent", [RoomIntent.EXTEND, RoomIntent.UPDATE])
@pytest.mark.parametrize("images", [[], [IMAGE]])
async def test_revision_shares_fallback_and_repair(
    intent: RoomIntent, images: list[ImageInput]
) -> None:
    interpreter, fake = _interpreter({"best": [quota()], "middle": [INVALID, VALID]})
    assert (
        await interpreter.revise_room(sample_spec(), images, "change the room", intent)
        == sample_spec()
    )
    assert fake.models_called() == ["best", "middle", "middle"]
    request = fake.requests[1]
    prompt = request["contents"][0].parts[-1].text
    assert sample_spec().model_dump_json() in prompt
    assert "change the room" in prompt
    assert "same origin" in prompt
    assert "Keep ids" in prompt
    if intent is RoomIntent.EXTEND:
        assert "ONE closed wall loop" in prompt
        assert "bounding box" in prompt
    else:
        assert "only the requested change" in prompt
    assert len(request["contents"][0].parts) == len(images) + 1
    assert request["config"].response_json_schema is not None


async def test_unconfigured_provider_rejects_revision() -> None:
    with pytest.raises(InterpretationFailed, match="not configured"):
        await UnconfiguredAiProvider().revise_room(sample_spec(), [], "fix wall", RoomIntent.UPDATE)
