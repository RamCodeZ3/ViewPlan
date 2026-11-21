import asyncio
import base64
import json
from types import SimpleNamespace
from typing import Any

import httpx
import pytest
from google.genai import errors

from infrastructure.labeling.gemini_labeler import GeminiLabeler
from infrastructure.labeling.ollama_qwen import OllamaQwenLabeler
from infrastructure.labeling.sam3_cuda import Sam3CudaLabeler
from modules.generation.domain.detections import Detection, MeasuredBox
from modules.generation.domain.entities import ImageInput
from tests.unit.test_gemini import FakeModels


async def test_qwen_sends_local_image_and_parses_normalized_boxes() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        data = json.loads(request.content)
        assert request.url.path == "/api/chat"
        assert data["model"] == "qwen3-vl:8b" and data["stream"] is False
        assert data["messages"][0]["images"] == [base64.b64encode(b"jpeg").decode()]
        return httpx.Response(
            200,
            json={
                "message": {
                    "content": json.dumps(
                        {
                            "detections": [
                                {"label": "chair", "confidence": 0.8, "box": [0.1, 0.2, 0.6, 0.9]},
                            ]
                        }
                    )
                }
            },
        )

    labeler = OllamaQwenLabeler(transport=httpx.MockTransport(handler))
    frames = await labeler.label([ImageInput(b"jpeg", "image/jpeg")], ["chair"])
    assert frames[0].frame_index == 0
    assert frames[0].detections == [Detection("chair", 0.8, (0.1, 0.2, 0.6, 0.9))]


@pytest.mark.parametrize("model", ["qwen3-vl:235b-cloud", "QWEN-CLOUD:latest"])
def test_cloud_models_are_rejected(model: str) -> None:
    with pytest.raises(ValueError, match="Cloud"):
        OllamaQwenLabeler(model=model)


@pytest.mark.parametrize("box", [(-0.1, 0, 1, 1), (0.5, 0, 0.2, 1), (0, 0, 1, float("nan"))])
def test_invalid_boxes_are_rejected(box: tuple[float, float, float, float]) -> None:
    with pytest.raises(ValueError):
        Detection("chair", 0.8, box)


async def test_qwen_network_errors_propagate_to_selection() -> None:
    labeler = OllamaQwenLabeler(transport=httpx.MockTransport(lambda request: httpx.Response(503)))
    with pytest.raises(httpx.HTTPStatusError):
        await labeler.label([ImageInput(b"jpeg", "image/jpeg")], ["chair"])


async def test_gemini_names_measured_boxes_and_falls_through_models() -> None:
    fake = FakeModels(
        {
            "first": [errors.ServerError(503, {"error": {"message": "offline"}})],
            "second": [json.dumps({"boxes": [{"id": 0, "label": "table"}]})],
        }
    )
    client = SimpleNamespace(aio=SimpleNamespace(models=fake))
    labeler = GeminiLabeler(client, ["first", "second"])  # type: ignore[arg-type]
    box = MeasuredBox("other", 0.2, (1, 0, 1), (2, 1, 2))
    assert await labeler.name_boxes([ImageInput(b"jpeg", "image/jpeg")], [box], ["table"]) == [
        "table"
    ]
    assert box.minimum == (1, 0, 1) and box.maximum == (2, 1, 2)
    assert fake.models_called() == ["first", "second"]
    schema = fake.requests[-1]["config"].response_json_schema
    assert set(schema["$defs"]["NamedBox"]["properties"]) == {"id", "label"}


async def test_gemini_rejects_missing_or_extra_box_ids() -> None:
    fake = FakeModels({"first": [json.dumps({"boxes": [{"id": 1, "label": "table"}]})]})
    client = SimpleNamespace(aio=SimpleNamespace(models=fake))
    labeler = GeminiLabeler(client, ["first"])  # type: ignore[arg-type]
    with pytest.raises(RuntimeError):
        await labeler.name_boxes([], [MeasuredBox("other", 0.1, (0, 0, 0), (1, 1, 1))], ["table"])


async def test_sam_timeout_terminates_subprocess(monkeypatch: pytest.MonkeyPatch) -> None:
    class Process:
        killed = False
        returncode = 0

        async def wait(self) -> int:
            if not self.killed:
                await asyncio.sleep(1)
            return 0

        def kill(self) -> None:
            self.killed = True

    process = Process()

    async def create(*args: str, **kwargs: Any) -> Process:
        assert args[1:4] == ("-P", "-m", "infrastructure.labeling.sam3_cuda")
        return process

    monkeypatch.setattr(asyncio, "create_subprocess_exec", create)
    with pytest.raises(TimeoutError):
        await Sam3CudaLabeler(timeout_seconds=0.001).label([], ["chair"])
    assert process.killed
