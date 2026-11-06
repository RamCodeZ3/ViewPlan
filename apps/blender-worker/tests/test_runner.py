import stat
from pathlib import Path

import pytest
from modules.generation.domain.errors import RoomBuildFailed
from modules.rooms.domain.room_spec import RoomSpec

from runner import BlenderFailed, BlenderRoomBuilder, resolve_blender, run_blender

SPEC = RoomSpec.model_validate(
    {
        "version": 1,
        "dimensions": {"width": 3, "length": 3, "height": 2.5},
        "walls": [
            {"id": "a", "start": [0, 0], "end": [3, 0]},
            {"id": "b", "start": [3, 0], "end": [0, 3]},
            {"id": "c", "start": [0, 3], "end": [0, 0]},
        ],
    }
)


def _fake_blender(tmp_path: Path, body: str) -> str:
    """A stand-in executable that receives the same argv Blender would."""
    script = tmp_path / "fake-blender"
    script.write_text(f"#!/bin/sh\nfor last; do :; done\n{body}\n")
    script.chmod(script.stat().st_mode | stat.S_IEXEC)
    return str(script)


def _output_arg() -> str:
    # The output path is the argument right after the spec path, which follows "--".
    return 'out=$(printf "%s\\n" "$@" | sed -n "/^--$/{n;n;p;}")'


async def test_successful_run_produces_output(tmp_path: Path) -> None:
    blender = _fake_blender(tmp_path, f'{_output_arg()}\necho glb > "$out"')
    output = tmp_path / "room.glb"

    await run_blender(tmp_path / "spec.json", output, blender_bin=blender, draco=False)

    assert output.read_text().strip() == "glb"


async def test_draco_flag_is_forwarded(tmp_path: Path) -> None:
    blender = _fake_blender(tmp_path, '[ "$last" = "--draco" ] || exit 3')

    await run_blender(tmp_path / "s.json", tmp_path / "o.glb", blender_bin=blender, draco=True)


async def test_non_zero_exit_raises_with_stderr(tmp_path: Path) -> None:
    blender = _fake_blender(tmp_path, 'echo "Traceback: bad spec" >&2\nexit 1')

    with pytest.raises(BlenderFailed, match="bad spec"):
        await run_blender(tmp_path / "s.json", tmp_path / "o.glb", blender_bin=blender)


async def test_timeout_kills_the_process(tmp_path: Path) -> None:
    blender = _fake_blender(tmp_path, "sleep 5")

    with pytest.raises(BlenderFailed, match="exceeded"):
        await run_blender(
            tmp_path / "s.json", tmp_path / "o.glb", blender_bin=blender, timeout_seconds=0.2
        )


async def test_builder_writes_spec_and_maps_failures(tmp_path: Path) -> None:
    blender = _fake_blender(tmp_path, "exit 1")
    builder = BlenderRoomBuilder(blender, timeout=5, memory_limit_mb=0, draco=False)

    with pytest.raises(RoomBuildFailed, match="Building the 3D model failed"):
        await builder.build(SPEC, tmp_path / "room.glb")
    assert RoomSpec.model_validate_json((tmp_path / "room.spec.json").read_text()) == SPEC


async def test_builder_reports_missing_blender(tmp_path: Path) -> None:
    builder = BlenderRoomBuilder(
        str(tmp_path / "missing"), timeout=5, memory_limit_mb=0, draco=False
    )

    with pytest.raises(RoomBuildFailed, match="not installed"):
        await builder.build(SPEC, tmp_path / "room.glb")


def test_resolve_blender_accepts_file_folder_or_path(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    release = tmp_path / "blender-5.2.3-linux-x64"
    release.mkdir()
    binary = Path(_fake_blender(release, "exit 0"))
    binary.rename(release / "blender")
    executable = str(release / "blender")

    assert resolve_blender(executable) == executable
    assert resolve_blender(str(release)) == executable
    monkeypatch.setenv("PATH", str(release))
    assert resolve_blender(None) == executable
    assert resolve_blender(str(tmp_path / "missing")) is None
