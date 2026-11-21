from dataclasses import dataclass

import numpy as np

from point_cloud import Points


@dataclass(frozen=True, slots=True)
class Plane:
    normal: Points
    offset: float
    points: Points


def fit_planes(points: Points, tolerance: float, iterations: int, min_points: int) -> list[Plane]:
    remaining = points[np.isfinite(points).all(axis=1)]
    rng = np.random.default_rng(42)
    result: list[Plane] = []
    while len(remaining) >= min_points and len(result) < 16:
        best = np.zeros(len(remaining), dtype=bool)
        for _ in range(iterations):
            a, b, c = remaining[rng.choice(len(remaining), 3, replace=False)]
            normal = np.cross(b - a, c - a)
            length = np.linalg.norm(normal)
            if length < 1e-8:
                continue
            normal /= length
            mask = np.abs(remaining @ normal - a @ normal) < tolerance
            if mask.sum() > best.sum():
                best = mask
        if best.sum() < min_points:
            break
        inliers = remaining[best]
        center = inliers.mean(axis=0)
        _, _, vectors = np.linalg.svd(inliers - center, full_matrices=False)
        normal = vectors[-1]
        result.append(Plane(normal, float(center @ normal), inliers))
        remaining = remaining[~best]
    return result


def floor_transform(normal: Points, floor_point: Points) -> Points:
    up = normal if normal[1] > 0 else -normal
    x = np.array([1.0, 0.0, 0.0])
    if abs(x @ up) > 0.9:
        x = np.array([0.0, 0.0, 1.0])
    x -= (x @ up) * up
    x /= np.linalg.norm(x)
    rotation = np.stack((x, up, np.cross(x, up)))
    transform = np.eye(4)
    transform[:3, :3] = rotation
    transform[:3, 3] = -rotation @ floor_point
    return transform


def transform_points(points: Points, transform: Points) -> Points:
    return points @ transform[:3, :3].T + transform[:3, 3]
