from dataclasses import dataclass
from itertools import combinations

import numpy as np
from modules.rooms.domain.room_spec import Opening, Wall

from planes import fit_planes, floor_transform, transform_points
from point_cloud import Points


@dataclass(frozen=True, slots=True)
class Layout:
    walls: list[Wall]
    openings: list[Opening]
    height: float | None
    transform: Points
    points: Points
    floor_found: bool

    @property
    def complete(self) -> bool:
        return self.floor_found and self.height is not None and len(self.walls) >= 3


def detect_layout(
    points: Points,
    tolerance: float = 0.06,
    iterations: int = 120,
    min_points: int = 150,
    gap_step: float = 0.15,
) -> Layout:
    planes = fit_planes(points, tolerance, iterations, min_points)
    horizontal = [p for p in planes if abs(p.normal[1]) > 0.75]
    if not horizontal:
        return Layout([], [], None, np.eye(4), points, False)
    floor = min(horizontal, key=lambda p: float(np.median(p.points[:, 1])))
    transform = floor_transform(floor.normal, floor.points.mean(axis=0))
    aligned = transform_points(points, transform)
    levels = [float(np.median(transform_points(p.points, transform)[:, 1])) for p in horizontal]
    height = max(levels) if max(levels) > 1.5 else None
    vertical = []
    for plane in planes:
        normal = transform[:3, :3] @ plane.normal
        if abs(normal[1]) < 0.15:
            samples = transform_points(plane.points, transform)
            n = normal[[0, 2]]
            n /= np.linalg.norm(n)
            vertical.append((n, float(np.median(samples[:, [0, 2]] @ n)), samples))
    if len(vertical) < 3:
        return Layout([], [], height, transform, aligned, True)
    center = np.median(aligned[:, [0, 2]], axis=0)
    boundaries = [
        (n if center @ n <= d else -n, d if center @ n <= d else -d, s) for n, d, s in vertical
    ]
    vertices: list[Points] = []
    for (a, da, _), (b, db, _) in combinations(boundaries, 2):
        matrix = np.stack((a, b))
        if abs(np.linalg.det(matrix)) < 0.05:
            continue
        vertex = np.linalg.solve(matrix, [da, db])
        if all(vertex @ n <= d + tolerance * 2 for n, d, _ in boundaries) and not any(
            np.linalg.norm(vertex - old) < tolerance for old in vertices
        ):
            vertices.append(vertex)
    if len(vertices) < 3 or len(vertices) != len(boundaries):
        return Layout([], [], height, transform, aligned, True)
    polygon = np.asarray(vertices)
    center = polygon.mean(axis=0)
    polygon = polygon[np.argsort(np.arctan2(polygon[:, 1] - center[1], polygon[:, 0] - center[0]))]
    origin = polygon.min(axis=0)
    polygon -= origin
    transform[[0, 2], 3] -= origin
    aligned[:, [0, 2]] -= origin
    walls = [
        Wall(id=f"w{i + 1}", start=tuple(a), end=tuple(b))
        for i, (a, b) in enumerate(zip(polygon, np.roll(polygon, -1, axis=0), strict=True))
    ]
    openings: list[Opening] = []
    if height is not None:
        for wall in walls:
            openings.extend(detect_gaps(aligned, wall, height, tolerance, gap_step))
    return Layout(walls, openings, height, transform, aligned, True)


def detect_gaps(
    points: Points,
    wall: Wall,
    height: float,
    tolerance: float,
    step: float,
) -> list[Opening]:
    start = np.asarray(wall.start)
    direction = (np.asarray(wall.end) - start) / wall.length
    delta = points[:, [0, 2]] - start
    along = delta @ direction
    distance = np.abs(delta @ np.array([-direction[1], direction[0]]))
    mask = (distance < tolerance) & (along > 0) & (along < wall.length)
    counts, xedges, yedges = np.histogram2d(
        along[mask],
        points[mask, 1],
        bins=(max(3, int(np.ceil(wall.length / step))), max(3, int(np.ceil(height / step)))),
        range=((0, wall.length), (0, height)),
    )
    empty = counts == 0
    # Enclosed empty components require observed wall above and on both sides.
    visited = np.zeros_like(empty)
    openings: list[Opening] = []
    for x, y in zip(*np.where(empty), strict=True):
        if visited[x, y]:
            continue
        stack = [(int(x), int(y))]
        component = []
        while stack:
            i, j = stack.pop()
            if not (0 <= i < empty.shape[0] and 0 <= j < empty.shape[1]):
                continue
            if visited[i, j] or not empty[i, j]:
                continue
            visited[i, j] = True
            component.append((i, j))
            stack.extend(((i - 1, j), (i + 1, j), (i, j - 1), (i, j + 1)))
        cells = np.asarray(component)
        low, high = cells.min(axis=0), cells.max(axis=0) + 1
        if low[0] == 0 or high[0] == empty.shape[0] or high[1] == empty.shape[1]:
            continue
        width = float(xedges[high[0]] - xedges[low[0]])
        opening_height = float(yedges[high[1]] - yedges[low[1]])
        if width < 0.45 or opening_height < 0.45 or len(cells) < 0.8 * np.prod(high - low):
            continue
        sill = float(yedges[low[1]])
        is_door = sill < step * 1.5
        if is_door:
            opening_height += sill
            sill = 0.0
        openings.append(
            Opening(
                id=f"{wall.id}-o{len(openings) + 1}",
                wall=wall.id,
                type="door" if is_door else "window",
                offset=float(xedges[low[0]]),
                width=width,
                height=opening_height,
                sill=sill,
            )
        )
    return openings
