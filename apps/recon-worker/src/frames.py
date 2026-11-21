import asyncio
import math
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from numpy.typing import NDArray
from PIL import Image

from config import WorkerSettings

# Laplacian variance falls as resolution grows, so frames are scored at one fixed size.
SHARPNESS_LONG_SIDE = 640


class FrameExtractionFailed(RuntimeError):
    pass


def laplacian_variance(gray: NDArray[np.float64]) -> float:
    if gray.ndim != 2 or min(gray.shape) < 3:
        return 0.0
    center = gray[1:-1, 1:-1]
    laplacian = gray[:-2, 1:-1] + gray[2:, 1:-1] + gray[1:-1, :-2] + gray[1:-1, 2:] - 4 * center
    return float(laplacian.var())


def sharpness(image: Image.Image) -> float:
    gray = image.convert("L")
    scale = SHARPNESS_LONG_SIDE / max(gray.size)
    if scale < 1:
        size = (max(1, round(gray.width * scale)), max(1, round(gray.height * scale)))
        gray = gray.resize(size, Image.Resampling.BOX)
    return laplacian_variance(np.asarray(gray, dtype=np.float64))


def sample_fps(duration: float, settings: WorkerSettings) -> float:
    return min(settings.video_sample_fps, settings.video_max_samples / duration)


def select_frames(scores: list[float], count: int, threshold: float) -> list[int]:
    sharp = [
        index for index, score in enumerate(scores) if math.isfinite(score) and score >= threshold
    ]
    if len(sharp) < 8:
        raise FrameExtractionFailed(
            "Fewer than 8 sharp frames remain. Record slowly with the lights on and try again."
        )
    size = min(count, len(sharp))
    return [sharp[round(index * (len(sharp) - 1) / (size - 1))] for index in range(size)]


async def _run(args: list[str], deadline_seconds: float) -> bytes:
    try:
        process = await asyncio.create_subprocess_exec(
            *args, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE
        )
    except OSError as error:
        raise FrameExtractionFailed("Video tools are unavailable on this worker") from error
    try:
        stdout, _ = await asyncio.wait_for(process.communicate(), deadline_seconds)
    except (TimeoutError, asyncio.CancelledError):
        process.kill()
        await process.communicate()
        raise
    if process.returncode:
        raise FrameExtractionFailed("The video could not be read. Upload a valid mp4, mov or webm.")
    return stdout


def _choose(root: Path, settings: WorkerSettings) -> list[bytes]:
    paths = sorted(root.glob("*.jpg"))
    scores = []
    for path in paths:
        with Image.open(path) as image:
            scores.append(sharpness(image))
    return [
        paths[index].read_bytes()
        for index in select_frames(
            scores, settings.video_frame_count, settings.video_blur_threshold
        )
    ]


async def extract_frames(data: bytes, settings: WorkerSettings) -> list[bytes]:
    with TemporaryDirectory(prefix="room-frames-") as directory:
        root = Path(directory)
        source = root / "input"
        await asyncio.to_thread(source.write_bytes, data)
        try:
            result = await _run(
                [
                    "ffprobe",
                    "-v",
                    "error",
                    "-show_entries",
                    "format=duration",
                    "-of",
                    "default=noprint_wrappers=1:nokey=1",
                    str(source),
                ],
                settings.video_timeout_seconds,
            )
            try:
                duration = float(result.strip())
            except ValueError as error:
                raise FrameExtractionFailed("The video duration could not be read") from error
            if not math.isfinite(duration) or duration <= 0:
                raise FrameExtractionFailed("The video duration could not be read")
            if duration > settings.video_max_seconds:
                raise FrameExtractionFailed(
                    f"The video must be at most {settings.video_max_seconds:g} seconds"
                )
            transcoded = root / "video.mp4"
            await _run(
                [
                    "ffmpeg",
                    "-v",
                    "error",
                    "-y",
                    "-i",
                    str(source),
                    "-map",
                    "0:v:0",
                    "-an",
                    "-vf",
                    "scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
                    "-c:v",
                    "mpeg4",
                    "-threads",
                    "1",
                    str(transcoded),
                ],
                settings.video_timeout_seconds,
            )
            await _run(
                [
                    "ffmpeg",
                    "-v",
                    "error",
                    "-i",
                    str(transcoded),
                    "-vf",
                    f"fps={sample_fps(duration, settings):g}",
                    "-threads",
                    "1",
                    str(root / "%03d.jpg"),
                ],
                settings.video_timeout_seconds,
            )
        except TimeoutError as error:
            raise FrameExtractionFailed(
                "Video processing timed out. Try a smaller video."
            ) from error
        return await asyncio.to_thread(_choose, root, settings)
