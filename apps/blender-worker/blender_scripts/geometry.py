"""Pure geometry helpers. Spec coordinates are [x, z] on the floor with y up (glTF).

Blender is Z-up, and the glTF exporter maps Blender (x, y, z) to glTF (x, z, -y), so a spec
point (x, z) at height y is placed at Blender (x, -z, y).
"""

import math

Vec3 = tuple[float, float, float]
Face = tuple[int, ...]


def to_blender(x: float, z: float, y: float) -> Vec3:
    return (x, -z, y)


def yaw_axes(degrees: float) -> tuple[tuple[float, float], tuple[float, float]]:
    """Local x and z axes on the floor plane after rotating around +Y (glTF convention)."""
    theta = math.radians(degrees)
    return (math.cos(theta), -math.sin(theta)), (math.sin(theta), math.cos(theta))


def box(
    center: tuple[float, float],
    axis_u: tuple[float, float],
    axis_v: tuple[float, float],
    half_u: float,
    half_v: float,
    base: float,
    height: float,
) -> tuple[list[Vec3], list[Face]]:
    cx, cz = center
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    footprint = [
        (
            cx + su * half_u * axis_u[0] + sv * half_v * axis_v[0],
            cz + su * half_u * axis_u[1] + sv * half_v * axis_v[1],
        )
        for su, sv in corners
    ]
    vertices = [to_blender(x, z, base) for x, z in footprint]
    vertices += [to_blender(x, z, base + height) for x, z in footprint]
    faces: list[Face] = [
        (0, 3, 2, 1),
        (4, 5, 6, 7),
        (0, 1, 5, 4),
        (1, 2, 6, 5),
        (2, 3, 7, 6),
        (3, 0, 4, 7),
    ]
    return vertices, faces


def wall_frame(
    start: tuple[float, float], end: tuple[float, float]
) -> tuple[float, tuple[float, float], tuple[float, float]]:
    """Length, unit direction and unit normal of a wall segment on the floor plane."""
    dx, dz = end[0] - start[0], end[1] - start[1]
    length = math.hypot(dx, dz)
    direction = (dx / length, dz / length)
    return length, direction, (-direction[1], direction[0])


def point_along(
    start: tuple[float, float], direction: tuple[float, float], distance: float
) -> tuple[float, float]:
    return start[0] + direction[0] * distance, start[1] + direction[1] * distance


def signed_area(points: list[tuple[float, float]]) -> float:
    return 0.5 * sum(
        x1 * z2 - x2 * z1
        for (x1, z1), (x2, z2) in zip(points, points[1:] + points[:1], strict=True)
    )
