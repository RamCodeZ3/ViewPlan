import math

import pytest
from geometry import box, point_along, signed_area, to_blender, wall_frame, yaw_axes


def test_spec_points_map_to_blender_z_up() -> None:
    assert to_blender(1.0, 2.0, 3.0) == (1.0, -2.0, 3.0)


def test_wall_frame_of_diagonal_wall() -> None:
    length, direction, normal = wall_frame((0.0, 0.0), (3.0, 4.0))

    assert length == pytest.approx(5.0)
    assert direction == pytest.approx((0.6, 0.8))
    assert normal == pytest.approx((-0.8, 0.6))


def test_yaw_matches_gltf_rotation_around_y() -> None:
    axis_x, axis_z = yaw_axes(90)

    assert axis_x == pytest.approx((0.0, -1.0))
    assert axis_z == pytest.approx((1.0, 0.0))


def test_box_spans_requested_extents() -> None:
    vertices, faces = box((2.0, 1.0), (1.0, 0.0), (0.0, 1.0), 1.0, 0.5, 0.25, 2.0)

    xs = [v[0] for v in vertices]
    spec_z = [-v[1] for v in vertices]
    heights = [v[2] for v in vertices]
    assert (min(xs), max(xs)) == (1.0, 3.0)
    assert (min(spec_z), max(spec_z)) == (0.5, 1.5)
    assert (min(heights), max(heights)) == (0.25, 2.25)
    assert len(faces) == 6
    assert all(len(face) == 4 for face in faces)


def test_point_along_and_area() -> None:
    assert point_along((1.0, 1.0), (0.0, 1.0), 2.5) == (1.0, 3.5)
    square = [(0.0, 0.0), (2.0, 0.0), (2.0, 2.0), (0.0, 2.0)]
    assert signed_area(square) == pytest.approx(4.0)
    assert signed_area(list(reversed(square))) == pytest.approx(-4.0)
    assert signed_area([(0.0, 0.0), (1.0, 0.0), (2.0, 0.0)]) == pytest.approx(0.0)


def test_rotated_box_keeps_its_footprint_area() -> None:
    axis_u, axis_v = yaw_axes(30)
    vertices, _ = box((0.0, 0.0), axis_u, axis_v, 1.0, 0.5, 0.0, 1.0)
    footprint = [(v[0], -v[1]) for v in vertices[:4]]

    assert abs(signed_area(footprint)) == pytest.approx(2.0)
    assert math.dist(footprint[0], footprint[1]) == pytest.approx(2.0)
