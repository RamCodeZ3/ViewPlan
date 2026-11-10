import json
import struct

import numpy as np
from modules.generation.domain.reconstruction import ReconstructedFrame, Reconstruction
from numpy.typing import NDArray

Points = NDArray[np.float64]


def project_depth(frame: ReconstructedFrame, stride: int = 1) -> Points:
    depth = np.asarray(frame.depth, dtype=float)
    v, u = np.mgrid[: depth.shape[0] : stride, : depth.shape[1] : stride]
    z = depth[::stride, ::stride]
    k = np.asarray(frame.intrinsics)
    pixels = np.stack((u * z, v * z, z), axis=-1).reshape(-1, 3)
    camera = pixels @ np.linalg.inv(k).T
    pose = np.asarray(frame.pose)
    world = camera @ pose[:3, :3].T + pose[:3, 3]
    valid = (z.ravel() > 0) & np.isfinite(world).all(axis=1)
    return world[valid]


def fuse_frames(reconstruction: Reconstruction, max_points: int = 60000) -> Points:
    if not reconstruction.frames:
        return np.empty((0, 3))
    points = np.concatenate([project_depth(frame, 4) for frame in reconstruction.frames])
    if len(points) > max_points:
        points = points[np.linspace(0, len(points) - 1, max_points, dtype=int)]
    return points * reconstruction.metric_scale


def cloud_glb(points: Points, max_points: int = 15000) -> bytes:
    points = points[np.isfinite(points).all(axis=1)]
    if not len(points):
        raise ValueError("Cannot export an empty cloud")
    points = points[np.linspace(0, len(points) - 1, min(len(points), max_points), dtype=int)]
    positions = points.astype("<f4")
    binary = positions.tobytes()
    document = {
        "asset": {"version": "2.0"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0}, "mode": 0}]}],
        "buffers": [{"byteLength": len(binary)}],
        "bufferViews": [{"buffer": 0, "byteLength": len(binary), "target": 34962}],
        "accessors": [
            {
                "bufferView": 0,
                "componentType": 5126,
                "count": len(points),
                "type": "VEC3",
                "min": positions.min(axis=0).tolist(),
                "max": positions.max(axis=0).tolist(),
            }
        ],
    }
    encoded = json.dumps(document, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    return (
        struct.pack("<4sII", b"glTF", 2, 28 + len(encoded) + len(binary))
        + struct.pack("<I4s", len(encoded), b"JSON")
        + encoded
        + struct.pack("<I4s", len(binary), b"BIN\0")
        + binary
    )
