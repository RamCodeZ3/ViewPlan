import asyncio
import json
import sys
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory

from modules.generation.domain.detections import Detection, FrameDetections
from modules.generation.domain.entities import ImageInput


@dataclass(frozen=True, slots=True)
class LocalSamLabeler:
    backend: str
    timeout_seconds: float = 120
    model_dir: str | None = None

    async def label(self, frames: list[ImageInput], categories: list[str]) -> list[FrameDetections]:
        with TemporaryDirectory() as directory:
            root = Path(directory)
            for index, image in enumerate(frames):
                await asyncio.to_thread((root / f"{index:04}.jpg").write_bytes, image.data)
            await asyncio.to_thread(
                (root / "request.json").write_text,
                json.dumps(
                    {
                        "categories": categories,
                        "model_dir": self.model_dir,
                    }
                ),
            )
            process = await asyncio.create_subprocess_exec(
                sys.executable,
                # -P keeps the worker's cwd, whose profile.py shadows the stdlib, off sys.path.
                "-P",
                "-m",
                f"infrastructure.labeling.sam3_{self.backend}",
                str(root),
                stdout=asyncio.subprocess.DEVNULL,
                stderr=asyncio.subprocess.DEVNULL,
            )
            try:
                await asyncio.wait_for(process.wait(), self.timeout_seconds)
            except (TimeoutError, asyncio.CancelledError):
                process.kill()
                await process.wait()
                raise
            if process.returncode:
                raise RuntimeError(f"SAM 3 {self.backend} is unavailable")
            data = json.loads(await asyncio.to_thread((root / "result.json").read_text))
            return [
                FrameDetections(
                    frame["frame_index"],
                    [
                        Detection(d["label"], d["confidence"], tuple(d["box"]), d.get("mask"))
                        for d in frame["detections"]
                    ],
                )
                for frame in data
            ]
