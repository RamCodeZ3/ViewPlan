import json
import struct
from dataclasses import replace

import numpy as np
import pytest
from modules.generation.domain.entities import ReferenceMeasure
from modules.rooms.domain.room_spec import RoomSpec
from numpy.typing import NDArray

from assemble import assemble, check_reference
from layout import detect_layout
from point_cloud import cloud_glb


def box_points(noise: float = 0.005) -> NDArray[np.float64]:
    x, z = np.meshgrid(np.linspace(0, 5, 80), np.linspace(0, 4, 65))
    floor = np.column_stack((x.ravel(), np.zeros(x.size), z.ravel()))
    ceiling = floor + np.array([0, 2.7, 0])
    x, y = np.meshgrid(np.linspace(0, 5, 100), np.linspace(0, 2.7, 70))
    front = np.column_stack((x.ravel(), y.ravel(), np.zeros(x.size)))
    door = (front[:, 0] > 1) & (front[:, 0] < 2) & (front[:, 1] < 2.1)
    back = front + np.array([0, 0, 4])
    window = (back[:, 0] > 2.5) & (back[:, 0] < 4) & (back[:, 1] > 1) & (back[:, 1] < 2.1)
    z, y = np.meshgrid(np.linspace(0, 4, 80), np.linspace(0, 2.7, 70))
    left = np.column_stack((np.zeros(z.size), y.ravel(), z.ravel()))
    points = np.concatenate(
        (floor, ceiling, front[~door], back[~window], left, left + np.array([5, 0, 0]))
    )
    return points + np.random.default_rng(2).normal(0, noise, points.shape)


def test_noisy_room_with_openings() -> None:
    layout = detect_layout(box_points())
    assert layout.complete
    assert layout.height == pytest.approx(2.7, abs=0.04)
    assert sorted(w.length for w in layout.walls) == pytest.approx([4, 4, 5, 5], abs=0.08)
    assert {o.type for o in layout.openings} == {"door", "window"}
    door = next(o for o in layout.openings if o.type == "door")
    assert door.sill == 0
    assert door.width == pytest.approx(1, abs=0.2)
    assert door.height == pytest.approx(2.1, abs=0.2)
    spec, quality = assemble(layout, check_reference(layout, ReferenceMeasure("wall", 5)), 8)
    assert RoomSpec.model_validate_json(spec.model_dump_json()) == spec
    assert quality["wallsDetected"] == 4


@pytest.mark.parametrize(
    ("reference", "rescaled", "fallback"),
    [
        (5.1, False, None),
        (5.7, True, None),
        (7.0, False, "scale_mismatch"),
    ],
)
def test_scale_thresholds(reference: float, rescaled: bool, fallback: str | None) -> None:
    layout = detect_layout(box_points())
    scale = check_reference(layout, ReferenceMeasure("wall", reference))
    assert (scale.factor != 1) is rescaled
    assert scale.fallback == fallback


def test_missing_floor_and_walls() -> None:
    empty = detect_layout(np.empty((0, 3)))
    assert not empty.complete and not empty.floor_found
    points = box_points()
    floor_only = detect_layout(points[np.abs(points[:, 1]) < 0.02])
    assert not floor_only.complete


def test_glb_binary_roundtrip() -> None:
    points = np.array([[0.0, 0.0, 0.0], [1.0, 2.0, 3.0]])
    data = cloud_glb(points)
    assert struct.unpack("<4sII", data[:12]) == (b"glTF", 2, len(data))
    size, kind = struct.unpack("<I4s", data[12:20])
    assert kind == b"JSON"
    document = json.loads(data[20 : 20 + size])
    assert document["meshes"][0]["primitives"][0]["mode"] == 0
    decoded = np.frombuffer(data[28 + size :], dtype="<f4").reshape(-1, 3)
    np.testing.assert_allclose(decoded, points)


def test_rotated_room_and_height_reference() -> None:
    angle = 0.4
    rotation = np.array(
        [[np.cos(angle), 0, np.sin(angle)], [0, 1, 0], [-np.sin(angle), 0, np.cos(angle)]]
    )
    layout = detect_layout(box_points() @ rotation.T + np.array([2, -1, 3]))
    assert layout.complete
    assert sorted(w.length for w in layout.walls) == pytest.approx([4, 4, 5, 5], abs=0.08)
    assert check_reference(layout, ReferenceMeasure("altura", 2.7)).error < 0.02
    assert check_reference(layout, ReferenceMeasure("puerta", 1)).error < 0.2


def test_concave_room_falls_back_instead_of_publishing_partial_walls() -> None:
    points = box_points(0)
    points = points[(points[:, 0] <= 2) | (points[:, 2] <= 2)]
    along, y = np.meshgrid(np.linspace(2, 4, 80), np.linspace(0, 2.7, 70))
    first = np.column_stack((np.full(along.size, 2), y.ravel(), along.ravel()))
    along, y = np.meshgrid(np.linspace(2, 5, 80), np.linspace(0, 2.7, 70))
    second = np.column_stack((along.ravel(), y.ravel(), np.full(along.size, 2)))
    layout = detect_layout(np.concatenate((points, first, second)))
    assert layout.floor_found and layout.height == pytest.approx(2.7, abs=0.05)
    assert not layout.complete


def test_missing_reference_dimension_falls_back_to_gemini() -> None:
    layout = replace(detect_layout(box_points()), openings=[])
    assert check_reference(layout, ReferenceMeasure("window", 1)).fallback == "scale_mismatch"
