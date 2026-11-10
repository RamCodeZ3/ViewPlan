from dataclasses import replace
from itertools import product

import numpy as np
from modules.generation.domain.detections import FrameDetections, MeasuredBox
from modules.generation.domain.reconstruction import Reconstruction
from modules.rooms.domain.room_spec import RoomObject

from layout import Layout
from planes import transform_points
from point_cloud import Points

CATEGORIES = ["table", "chair", "sofa", "cabinet", "shelf", "bed", "desk", "plant", "other"]


def project_detections(
    reconstruction: Reconstruction,
    detections: list[FrameDetections],
    transform: Points,
    scale_factor: float = 1.0,
) -> list[MeasuredBox]:
    result = []
    for frame_detections in detections:
        if not 0 <= frame_detections.frame_index < len(reconstruction.frames):
            raise ValueError("Detection references an unknown frame")
        frame = reconstruction.frames[frame_detections.frame_index]
        depth = np.asarray(frame.depth)
        height, width = depth.shape
        v, u = np.mgrid[:height, :width]
        for detection in frame_detections.detections:
            x0, y0, x1, y1 = detection.box
            selected = (
                (u >= x0 * width)
                & (u < x1 * width)
                & (v >= y0 * height)
                & (v < y1 * height)
                & np.isfinite(depth)
                & (depth > 0)
            )
            if detection.mask is not None:
                mask = np.asarray(detection.mask, dtype=bool)
                if mask.ndim != 2 or not mask.size:
                    raise ValueError("Invalid detection mask")
                rows = np.minimum((v * mask.shape[0] / height).astype(int), mask.shape[0] - 1)
                cols = np.minimum((u * mask.shape[1] / width).astype(int), mask.shape[1] - 1)
                selected &= mask[rows, cols]
            z = depth[selected]
            if len(z) < 4:
                continue
            pixels = np.stack((u[selected] * z, v[selected] * z, z), axis=-1)
            camera = pixels @ np.linalg.inv(np.asarray(frame.intrinsics)).T
            pose = np.asarray(frame.pose)
            world = (camera @ pose[:3, :3].T + pose[:3, 3]) * reconstruction.metric_scale
            world = world @ np.diag([1.0, -1.0, -1.0])
            points = transform_points(world, transform) * scale_factor
            low, high = np.quantile(points, [0.02, 0.98], axis=0)
            if high[1] <= 0:
                continue
            high = np.maximum(high, low + 0.05)
            result.append(
                MeasuredBox(detection.label, detection.confidence, tuple(low), tuple(high))
            )
    return result


def overlap(a: MeasuredBox, b: MeasuredBox) -> float:
    low = np.maximum(a.minimum, b.minimum)
    high = np.minimum(a.maximum, b.maximum)
    intersection = float(np.prod(np.maximum(0, high - low)))
    smaller = min(
        float(np.prod(np.subtract(a.maximum, a.minimum))),
        float(np.prod(np.subtract(b.maximum, b.minimum))),
    )
    return intersection / smaller if smaller > 0 else 0.0


def merge_boxes(boxes: list[MeasuredBox], threshold: float = 0.15) -> list[MeasuredBox]:
    result: list[MeasuredBox] = []
    for box in boxes:
        remaining = []
        for old in result:
            if old.label.casefold() == box.label.casefold() and overlap(old, box) >= threshold:
                box = MeasuredBox(
                    box.label,
                    max(box.confidence, old.confidence),
                    tuple(np.minimum(box.minimum, old.minimum)),
                    tuple(np.maximum(box.maximum, old.maximum)),
                )
            else:
                remaining.append(old)
        result = [*remaining, box]
    if len(result) < len(boxes):
        return merge_boxes(result, threshold)
    return result


def extend_to_floor(box: MeasuredBox) -> MeasuredBox:
    return replace(box, minimum=(box.minimum[0], 0.0, box.minimum[2]))


def room_objects(boxes: list[MeasuredBox]) -> list[RoomObject]:
    result = []
    for index, box in enumerate(boxes):
        box = extend_to_floor(box)
        size = np.subtract(box.maximum, box.minimum)
        center = (np.asarray(box.maximum) + box.minimum) / 2
        category = box.label.casefold() if box.label.casefold() in CATEGORIES else "other"
        result.append(
            RoomObject(
                id=f"obj{index + 1}",
                type=category,
                position=(float(center[0]), float(center[2])),
                size=(float(size[0]), float(size[2]), float(size[1])),
            )
        )
    return result


def unlabelled_boxes(
    layout: Layout, voxel_size: float = 0.2, min_points: int = 20
) -> list[MeasuredBox]:
    points = layout.points
    selected = (points[:, 1] > 0.15) & (points[:, 1] < (layout.height or 3) - 0.15)
    for wall in layout.walls:
        direction = np.subtract(wall.end, wall.start) / wall.length
        normal = np.array([-direction[1], direction[0]])
        selected &= np.abs((points[:, [0, 2]] - wall.start) @ normal) > 0.1
    points = points[selected]
    cells: dict[tuple[int, int, int], list[int]] = {}
    for index, cell in enumerate(np.floor(points / voxel_size).astype(int)):
        cells.setdefault(tuple(cell), []).append(index)
    result = []
    while cells:
        seed = next(iter(cells))
        stack = [seed]
        indices = []
        while stack:
            cell = stack.pop()
            if cell not in cells:
                continue
            indices.extend(cells.pop(cell))
            stack.extend(
                (cell[0] + delta[0], cell[1] + delta[1], cell[2] + delta[2])
                for delta in product((-1, 0, 1), repeat=3)
            )
        if len(indices) < min_points:
            continue
        cluster = points[indices]
        low, high = np.quantile(cluster, [0.02, 0.98], axis=0)
        if np.any(high - low < 0.1):
            continue
        result.append(MeasuredBox("other", 0.0, tuple(low), tuple(high)))
    return result
