import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest

from config import WorkerSettings
from frames import FrameExtractionFailed, extract_frames, laplacian_variance, select_frames


def test_blur_and_spread() -> None:
    assert laplacian_variance(np.ones((10, 10))) == 0
    checker = (np.indices((10, 10)).sum(axis=0) % 2).astype(float) * 255
    assert laplacian_variance(checker) > 100
    assert select_frames([200] * 20, 8, 100) == [0, 3, 5, 8, 11, 14, 16, 19]
    assert select_frames([0, 200] * 8, 12, 100) == list(range(1, 16, 2))
    with pytest.raises(FrameExtractionFailed, match="8 sharp"):
        select_frames([200] * 7, 12, 100)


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


async def test_duration_and_invalid_video(video: bytes) -> None:
    with pytest.raises(FrameExtractionFailed, match="at most"):
        await extract_frames(video, WorkerSettings(video_max_seconds=1))
    with pytest.raises(FrameExtractionFailed, match="could not be read"):
        await extract_frames(b"broken", WorkerSettings())
