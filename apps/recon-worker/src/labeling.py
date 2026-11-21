import asyncio
from dataclasses import dataclass, replace

from modules.generation.domain.detections import Detection, FrameDetections, MeasuredBox
from modules.generation.domain.entities import ImageInput
from modules.generation.domain.ports import MeasuredBoxLabeler, ObjectLabeler
from modules.generation.domain.reconstruction import Reconstruction

from config import WorkerSettings
from layout import Layout
from objects import CATEGORIES, merge_boxes, project_detections, unlabelled_boxes


@dataclass(frozen=True, slots=True)
class Labelers:
    qwen: ObjectLabeler | None = None
    sam_cuda: ObjectLabeler | None = None
    sam_openvino: ObjectLabeler | None = None
    gemini: MeasuredBoxLabeler | None = None

    async def detect(self, frames: list[ImageInput], profile: str) -> list[FrameDetections]:
        sam = (
            self.sam_cuda if profile == "cuda" else self.sam_openvino if profile == "cpu" else None
        )
        if sam is not None:
            try:
                detections = await sam.label(frames, CATEGORIES)
                if self.qwen is not None and any(
                    d.label in {"other", "", "unknown"} for f in detections for d in f.detections
                ):
                    try:
                        names = await self.qwen.label(frames, CATEGORIES)
                        return name_unknown(detections, names)
                    except Exception:
                        pass
                return [
                    FrameDetections(
                        frame.frame_index,
                        [
                            replace(d, confidence=0.0) if d.label in {"other", "", "unknown"} else d
                            for d in frame.detections
                        ],
                    )
                    for frame in detections
                ]
            except Exception:
                pass
        if self.qwen is None or profile == "none":
            raise RuntimeError("No local object labeler available")
        return await self.qwen.label(frames, CATEGORIES)


def name_unknown(sam: list[FrameDetections], qwen: list[FrameDetections]) -> list[FrameDetections]:
    names = {frame.frame_index: frame.detections for frame in qwen}
    result = []
    for frame in sam:
        detections = []
        for detection in frame.detections:
            candidates = names.get(frame.frame_index, [])
            if detection.label in {"other", "", "unknown"} and candidates:
                best = max(candidates, key=lambda d: box_overlap(detection, d))
                if box_overlap(detection, best) > 0.3:
                    detection = replace(
                        detection,
                        label=best.label,
                        confidence=min(detection.confidence, best.confidence),
                    )
            if detection.label in {"other", "", "unknown"}:
                detection = replace(detection, confidence=0.0)
            detections.append(detection)
        result.append(FrameDetections(frame.frame_index, detections))
    return result


def box_overlap(a: Detection, b: Detection) -> float:
    x = max(0.0, min(a.box[2], b.box[2]) - max(a.box[0], b.box[0]))
    y = max(0.0, min(a.box[3], b.box[3]) - max(a.box[1], b.box[1]))
    intersection = x * y
    union = (
        (a.box[2] - a.box[0]) * (a.box[3] - a.box[1])
        + (b.box[2] - b.box[0]) * (b.box[3] - b.box[1])
        - intersection
    )
    return intersection / union if union else 0.0


async def label_objects(
    labelers: Labelers,
    frames: list[ImageInput],
    reconstruction: Reconstruction,
    layout: Layout,
    scale: float,
    profile: str,
    settings: WorkerSettings,
) -> tuple[list[MeasuredBox], str | None, str | None]:
    reason = None
    try:
        detections = await asyncio.wait_for(
            labelers.detect(frames, profile), settings.labeler_timeout_seconds
        )
        boxes = await asyncio.to_thread(
            project_detections, reconstruction, detections, layout.transform, scale
        )
        boxes = merge_boxes(boxes, settings.object_merge_threshold)
    except Exception:
        reason = "labeler_unavailable"
        boxes = await asyncio.to_thread(
            unlabelled_boxes, layout, settings.object_voxel_size, settings.object_min_points
        )
        boxes = [
            replace(
                box,
                minimum=(box.minimum[0] * scale, box.minimum[1] * scale, box.minimum[2] * scale),
                maximum=(box.maximum[0] * scale, box.maximum[1] * scale, box.maximum[2] * scale),
            )
            for box in boxes
        ]
    indices = [
        i for i, box in enumerate(boxes) if box.confidence < settings.labeler_confidence_threshold
    ]
    if not indices:
        return boxes, reason, None
    reason = reason or "low_confidence"
    if labelers.gemini is None:
        return boxes, reason, "Gemini object labeling is not configured; review unnamed objects."
    try:
        names = await labelers.gemini.name_boxes(frames, [boxes[i] for i in indices], CATEGORIES)
        if len(names) != len(indices):
            raise ValueError("Labeler changed the number of measured boxes")
        for index, name in zip(indices, names, strict=True):
            boxes[index] = replace(boxes[index], label=name)
    except Exception:
        return boxes, reason, "Gemini could not name measured objects; review object labels."
    return boxes, reason, None
