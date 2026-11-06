import asyncio
import logging
import os
import resource
import shutil
from collections.abc import Callable
from pathlib import Path

from modules.generation.domain.errors import RoomBuildFailed
from modules.rooms.domain.room_spec import RoomSpec

BUILD_SCRIPT = Path(__file__).parent.parent / "blender_scripts" / "build_room.py"

logger = logging.getLogger(__name__)


class BlenderFailed(RuntimeError):
    pass


def resolve_blender(configured: str | None) -> str | None:
    """Find the Blender executable from BLENDER_BIN or the PATH.

    BLENDER_BIN may be an executable path, a command name, or the folder of an extracted
    Blender release; leaving it unset looks for `blender` on the PATH.
    """
    candidate = configured or "blender"
    path = Path(candidate).expanduser()
    if path.is_dir():
        path = path / "blender"
    if path.is_file() and os.access(path, os.X_OK):
        return str(path)
    return shutil.which(candidate)


def _memory_limit(megabytes: int) -> Callable[[], None] | None:
    if megabytes <= 0:
        return None
    limit = megabytes * 1024 * 1024

    def apply() -> None:
        resource.setrlimit(resource.RLIMIT_AS, (limit, limit))

    return apply


async def run_blender(
    spec_path: Path,
    output_path: Path,
    *,
    blender_bin: str = "blender",
    timeout_seconds: float = 180.0,
    memory_limit_mb: int = 0,
    draco: bool = True,
) -> None:
    extra = ["--draco"] if draco else []
    process = await asyncio.create_subprocess_exec(
        blender_bin,
        "--background",
        "--factory-startup",
        "--python-exit-code",
        "1",
        "--python",
        str(BUILD_SCRIPT),
        "--",
        str(spec_path),
        str(output_path),
        *extra,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        preexec_fn=_memory_limit(memory_limit_mb),
    )

    try:
        stdout, stderr = await asyncio.wait_for(process.communicate(), timeout=timeout_seconds)
    except TimeoutError:
        process.kill()
        await process.wait()
        raise BlenderFailed(f"Blender exceeded {timeout_seconds:.0f}s") from None

    if process.returncode != 0:
        output = (stderr or stdout).decode(errors="replace")
        raise BlenderFailed(output[-2000:])


class BlenderRoomBuilder:
    """RoomBuilder adapter that runs Blender headless, one process per build."""

    def __init__(self, blender_bin: str, timeout: float, memory_limit_mb: int, draco: bool) -> None:
        self._blender_bin = blender_bin
        self._timeout = timeout
        self._memory_limit_mb = memory_limit_mb
        self._draco = draco

    async def build(self, spec: RoomSpec, output: Path) -> None:
        spec_path = output.with_suffix(".spec.json")
        await asyncio.to_thread(spec_path.write_text, spec.model_dump_json())
        try:
            await run_blender(
                spec_path,
                output,
                blender_bin=self._blender_bin,
                timeout_seconds=self._timeout,
                memory_limit_mb=self._memory_limit_mb,
                draco=self._draco,
            )
        except BlenderFailed as error:
            logger.error("Blender build failed: %s", error)
            raise RoomBuildFailed(
                "Building the 3D model failed. Check that the spec describes a closed room."
            ) from error
        except FileNotFoundError as error:
            raise RoomBuildFailed("Blender is not installed on the worker.") from error
