import asyncio
import json
from pathlib import Path
from typing import Any

import pytest

from infrastructure.labeling.local_sam import LocalSamLabeler
from modules.generation.domain.detections import Detection, FrameDetections
from modules.generation.domain.entities import ImageInput


class Process:
    def __init__(self, returncode: int = 0) -> None:
        self.returncode = returncode

    async def wait(self) -> int:
        return self.returncode

    def kill(self) -> None: ...


async def test_runs_backend_module_with_safe_path(monkeypatch: pytest.MonkeyPatch) -> None:
    async def create(*args: str, **kwargs: Any) -> Process:
        assert args[1:4] == ("-P", "-m", "infrastructure.labeling.sam3_openvino")
        root = Path(args[4])
        assert (root / "0000.jpg").read_bytes() == b"image"
        assert json.loads((root / "request.json").read_text()) == {
            "categories": ["chair"],
            "model_dir": "/models",
        }
        detection = {"label": "chair", "confidence": 0.9, "box": [0.1, 0.1, 0.5, 0.5]}
        (root / "result.json").write_text(
            json.dumps([{"frame_index": 0, "detections": [detection]}])
        )
        return Process()

    monkeypatch.setattr(asyncio, "create_subprocess_exec", create)
    labeler = LocalSamLabeler("openvino", model_dir="/models")
    result = await labeler.label([ImageInput(b"image", "image/jpeg")], ["chair"])
    assert result == [FrameDetections(0, [Detection("chair", 0.9, (0.1, 0.1, 0.5, 0.5))])]


async def test_failed_backend_is_unavailable(monkeypatch: pytest.MonkeyPatch) -> None:
    async def create(*args: str, **kwargs: Any) -> Process:
        return Process(returncode=1)

    monkeypatch.setattr(asyncio, "create_subprocess_exec", create)
    with pytest.raises(RuntimeError, match="unavailable"):
        await LocalSamLabeler("cuda").label([], [])
