import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from config import WorkerSettings
from frames import (
    FrameExtractionFailed,
    extract_frames,
    laplacian_variance,
    sample_fps,
    select_frames,
    sharpness,
)


def test_blur_and_spread() -> None:
    assert laplacian_variance(np.ones((10, 10))) == 0
    checker = (np.indices((10, 10)).sum(axis=0) % 2).astype(float) * 255
    assert laplacian_variance(checker) > 100
    assert select_frames([200] * 20, 8, 100) == [0, 3, 5, 8, 11, 14, 16, 19]
    assert select_frames([0, 200] * 8, 12, 100) == list(range(1, 16, 2))
    with pytest.raises(FrameExtractionFailed, match="8 sharp"):
        select_frames([200] * 7, 12, 100)


def test_sharpness_does_not_depend_on_resolution() -> None:
    checker = (np.indices((60, 80)).sum(axis=0) // 4 % 2 * 255).astype(np.uint8)
    small = Image.fromarray(checker)
    large = small.resize((small.width * 3, small.height * 3), Image.Resampling.NEAREST)
    assert laplacian_variance(np.asarray(large, dtype=np.float64)) < laplacian_variance(
        np.asarray(small, dtype=np.float64)
    )
    assert sharpness(large.resize((1920, 1440), Image.Resampling.NEAREST)) == pytest.approx(
        sharpness(large.resize((640, 480), Image.Resampling.NEAREST)), rel=0.05
    )


def test_long_videos_spread_the_same_number_of_samples() -> None:
    settings = WorkerSettings(video_sample_fps=2, video_max_samples=60)
    assert sample_fps(20, settings) == 2
    assert sample_fps(30, settings) == 2
    assert sample_fps(90, settings) == pytest.approx(60 / 90)


@pytest.fixture
def video(tmp_path: Path) -> bytes:
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        pytest.skip("ffmpeg is missing")
    path = tmp_path / "test.mp4"
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "testsrc=size=320x240:rate=2",
            "-t",
            "5",
            "-pix_fmt",
            "yuv420p",
            "-threads",
            "1",
            str(path),
        ],
        check=True,
    )
    return path.read_bytes()


async def test_extract_video(video: bytes) -> None:
    frames = await extract_frames(video, WorkerSettings(video_blur_threshold=0))
    assert len(frames) == 10
    assert all(frame.startswith(b"\xff\xd8") for frame in frames)


async def test_long_video_samples_across_its_whole_length(video: bytes) -> None:
    settings = WorkerSettings(video_blur_threshold=0, video_max_samples=8, video_frame_count=12)
    assert len(await extract_frames(video, settings)) == 8


async def test_duration_and_invalid_video(video: bytes) -> None:
    with pytest.raises(FrameExtractionFailed, match="at most"):
        await extract_frames(video, WorkerSettings(video_max_seconds=1))
    with pytest.raises(FrameExtractionFailed, match="could not be read"):
        await extract_frames(b"broken", WorkerSettings())
