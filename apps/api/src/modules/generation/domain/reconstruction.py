from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class ReconstructedFrame:
    """Z-depth and OpenCV cam-to-world pose; intrinsics match the depth pixel grid."""

    depth: list[list[float]]
    pose: list[list[float]]
    intrinsics: list[list[float]]
    confidence: list[list[float]] | None = None


@dataclass(frozen=True, slots=True)
class Reconstruction:
    frames: list[ReconstructedFrame]
    metric_scale: float = 1.0
