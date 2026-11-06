"""Runs the real Blender scripts headless. Skipped unless Blender is available."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

from runner import resolve_blender, run_blender
from tests.glb import extras_by_node, position_bounds, read_gltf_json

FIXTURES = Path(__file__).resolve().parents[3] / "packages" / "room-spec" / "fixtures" / "valid"
BLENDER = resolve_blender(os.environ.get("BLENDER_BIN"))

pytestmark = [
    pytest.mark.blender,
    pytest.mark.skipif(BLENDER is None, reason="Blender is not installed"),
]


async def _build(tmp_path: Path, fixture: str, draco: bool = False) -> dict[str, Any]:
    output = tmp_path / "room.glb"
    assert BLENDER is not None
    await run_blender(
        FIXTURES / fixture, output, blender_bin=BLENDER, timeout_seconds=120, draco=draco
    )
    return read_gltf_json(output)


async def test_rectangular_room_has_expected_bounds_and_surfaces(tmp_path: Path) -> None:
    spec = json.loads((FIXTURES / "rectangular-room.json").read_text())
    document = await _build(tmp_path, "rectangular-room.json")

    low, high = position_bounds(document)
    half = spec["walls"][0]["thickness"] / 2
    assert low == pytest.approx([-half, 0.0, -half], abs=1e-3)
    assert high == pytest.approx([5.0 + half, 2.7, 4.0 + half], abs=1e-3)

    extras = extras_by_node(document)
    assert {name for name in extras if name.startswith("wall_")} == {
        "wall_w1",
        "wall_w2",
        "wall_w3",
        "wall_w4",
    }
    assert extras["floor"]["surface"] == "floor"
    assert extras["ceiling"]["surface"] == "ceiling"
    assert extras["object_obj1"] == {"surface": "object", "specId": "obj1", "objectType": "table"}
    assert not any(name.startswith("cutter_") for name in extras)
    assert "cameras" not in document
    assert "KHR_lights_punctual" not in document.get("extensionsUsed", [])


async def test_openings_add_geometry_to_their_wall(tmp_path: Path) -> None:
    document = await _build(tmp_path, "rectangular-room.json")

    meshes = {mesh["name"]: mesh for mesh in document["meshes"]}
    accessors = document["accessors"]

    def vertex_count(name: str) -> int:
        position = meshes[name]["primitives"][0]["attributes"]["POSITION"]
        return int(accessors[position]["count"])

    assert vertex_count("wall_w1") > vertex_count("wall_w2")


async def test_draco_compression(tmp_path: Path) -> None:
    document = await _build(tmp_path, "minimal-triangle.json", draco=True)

    assert "KHR_draco_mesh_compression" in document.get("extensionsUsed", [])
