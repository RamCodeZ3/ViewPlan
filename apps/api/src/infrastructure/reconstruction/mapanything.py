import asyncio
import json
import sys
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory

from modules.generation.domain.entities import ImageInput
from modules.generation.domain.reconstruction import ReconstructedFrame, Reconstruction

SCRIPT = Path(__file__).resolve()


class ReconstructionFailed(RuntimeError):
    pass


@dataclass(frozen=True, slots=True)
class MapAnythingReconstructor:
    profile: str
    timeout_seconds: float = 240
    cpu_resolution: int = 224

    async def reconstruct(self, frames: list[ImageInput]) -> Reconstruction:
        with TemporaryDirectory() as directory:
            root = Path(directory)
            for index, frame in enumerate(frames):
                await asyncio.to_thread((root / f"{index:04}.jpg").write_bytes, frame.data)
            process = await asyncio.create_subprocess_exec(
                sys.executable,
                str(SCRIPT),
                str(root),
                self.profile,
                str(self.cpu_resolution),
                stdout=asyncio.subprocess.DEVNULL,
                stderr=asyncio.subprocess.DEVNULL,
            )
            try:
                await asyncio.wait_for(process.wait(), self.timeout_seconds)
            except (TimeoutError, asyncio.CancelledError) as error:
                process.kill()
                await process.wait()
                if isinstance(error, asyncio.CancelledError):
                    raise
                raise ReconstructionFailed("MapAnything exceeded its timeout") from error
            if process.returncode:
                raise ReconstructionFailed("MapAnything is unavailable or reconstruction failed")
            data = json.loads(await asyncio.to_thread((root / "result.json").read_text))
            return Reconstruction([ReconstructedFrame(**frame) for frame in data])


def _run(root: Path, profile: str, resolution: int) -> None:
    import torch
    from mapanything.models import MapAnything
    from mapanything.utils.image import load_images

    model = MapAnything.from_pretrained("facebook/map-anything-apache").to(profile).eval()
    views = load_images(
        [str(path) for path in sorted(root.glob("*.jpg"))],
        resize_mode="longest_side",
        size=resolution if profile == "cpu" else 518,
    )
    with torch.inference_mode():
        predictions = model.infer(
            views,
            memory_efficient_inference=True,
            minibatch_size=1,
            use_amp=profile == "cuda",
            amp_dtype="bf16",
            apply_mask=True,
        )
    result = []
    for prediction in predictions:
        depth = prediction["depth_z"][0, ..., 0].detach().cpu().numpy()
        mask = prediction["mask"][0, ..., 0].detach().cpu().numpy()
        depth[~mask.astype(bool)] = 0
        result.append(
            {
                "depth": depth.tolist(),
                "pose": prediction["camera_poses"][0].detach().cpu().tolist(),
                "intrinsics": prediction["intrinsics"][0].detach().cpu().tolist(),
                "confidence": prediction["conf"][0].detach().cpu().tolist(),
            }
        )
    (root / "result.json").write_text(json.dumps(result, allow_nan=False))


if __name__ == "__main__":
    _run(Path(sys.argv[1]), sys.argv[2], int(sys.argv[3]))
