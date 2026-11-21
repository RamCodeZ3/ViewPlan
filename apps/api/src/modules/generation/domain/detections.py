import math
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Detection:
    """Normalized xyxy box; optional mask spans the entire preprocessed frame."""

    label: str
    confidence: float
    box: tuple[float, float, float, float]
    mask: list[list[bool]] | None = None

    def __post_init__(self) -> None:
        x0, y0, x1, y1 = self.box
        if not all(math.isfinite(v) for v in (*self.box, self.confidence)):
            raise ValueError("Detection values must be finite")
        if not (0 <= x0 < x1 <= 1 and 0 <= y0 < y1 <= 1 and 0 <= self.confidence <= 1):
            raise ValueError("Detection box and confidence must be normalized")


@dataclass(frozen=True, slots=True)
class FrameDetections:
    frame_index: int
    detections: list[Detection]


@dataclass(frozen=True, slots=True)
class MeasuredBox:
    label: str
    confidence: float
    minimum: tuple[float, float, float]
    maximum: tuple[float, float, float]
