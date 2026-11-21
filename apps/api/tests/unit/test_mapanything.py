import asyncio
import json
from pathlib import Path
from typing import Any

import pytest

from infrastructure.reconstruction.mapanything import MapAnythingReconstructor, ReconstructionFailed
from modules.generation.domain.entities import ImageInput


class Process:
    returncode = 0
    killed = False

    async def wait(self) -> int:
        return self.returncode

    def kill(self) -> None:
        self.killed = True


async def test_lazy_adapter_reads_subprocess_result(monkeypatch: pytest.MonkeyPatch) -> None:
    async def create(*args: str, **kwargs: Any) -> Process:
        assert args[1:4] == ("-P", "-m", "infrastructure.reconstruction.mapanything")
        root = Path(args[4])
        assert (root / "0000.jpg").read_bytes() == b"image"
        assert args[5:] == ("cpu", "224")
        (root / "result.json").write_text(
            json.dumps(
                [
                    {
                        "image_base64": "cHJvY2Vzc2Vk",
                        "depth": [[1.0]],
                        "pose": [
                            [1.0, 0.0, 0.0, 0.0],
                            [0.0, 1.0, 0.0, 0.0],
                            [0.0, 0.0, 1.0, 0.0],
                            [0.0, 0.0, 0.0, 1.0],
                        ],
                        "intrinsics": [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]],
                    }
                ]
            )
        )
        return Process()

    monkeypatch.setattr(asyncio, "create_subprocess_exec", create)
    result = await MapAnythingReconstructor("cpu").reconstruct([ImageInput(b"image", "image/jpeg")])
    assert result.frames[0].depth == [[1.0]]
    assert result.metric_scale == 1
    assert result.frames[0].processed_image == ImageInput(b"processed", "image/jpeg")


async def test_timeout_kills_and_reaps_process(monkeypatch: pytest.MonkeyPatch) -> None:
    class SlowProcess(Process):
        async def wait(self) -> int:
            if not self.killed:
                await asyncio.sleep(1)
            return 0

    process = SlowProcess()

    async def create(*args: str, **kwargs: Any) -> Process:
        return process

    monkeypatch.setattr(asyncio, "create_subprocess_exec", create)
    with pytest.raises(ReconstructionFailed, match="timeout"):
        await MapAnythingReconstructor("cpu", timeout_seconds=0.001).reconstruct([])
    assert process.killed


async def test_cloud_url_is_presigned_only_after_upload() -> None:
    from uuid import uuid4

    from modules.generation.api.router import generation_response
    from modules.generation.domain.entities import Generation
    from tests.fakes import FakeStorage

    generation = Generation.create(uuid4(), "", [], None, True)
    storage = FakeStorage()
    assert (await generation_response(generation, storage)).cloud_url is None
    generation.quality = {"cloudStored": True}
    response = await generation_response(generation, storage)
    assert response.cloud_url and f"generations/{generation.id}/cloud.glb" in response.cloud_url
