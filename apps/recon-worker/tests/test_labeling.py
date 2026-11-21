from dataclasses import dataclass, field

import numpy as np
import pytest
from modules.generation.domain.detections import Detection, FrameDetections, MeasuredBox
from modules.generation.domain.entities import ImageInput

from config import WorkerSettings
from labeler_factory import build_labelers
from labeling import Labelers, label_objects
from layout import Layout
from tests.test_objects import reconstruction


@dataclass
class Detector:
    detections: list[FrameDetections] = field(default_factory=list)
    calls: int = 0
    fails: bool = False

    async def label(self, frames: list[ImageInput], categories: list[str]) -> list[FrameDetections]:
        self.calls += 1
        if self.fails:
            raise RuntimeError("offline")
        return self.detections


@dataclass
class Namer:
    seen: list[MeasuredBox] = field(default_factory=list)

    async def name_boxes(
        self,
        frames: list[ImageInput],
        boxes: list[MeasuredBox],
        categories: list[str],
    ) -> list[str]:
        self.seen.extend(boxes)
        return ["chair"] * len(boxes)


@pytest.mark.parametrize(
    ("profile", "cuda_calls", "vino_calls", "qwen_calls"),
    [
        ("cuda", 1, 0, 0),
        ("cpu", 0, 1, 0),
    ],
)
async def test_profile_selection(
    profile: str, cuda_calls: int, vino_calls: int, qwen_calls: int
) -> None:
    cuda, vino, qwen = Detector(), Detector(), Detector()
    await Labelers(qwen, cuda, vino).detect([], profile)
    assert (cuda.calls, vino.calls, qwen.calls) == (cuda_calls, vino_calls, qwen_calls)


async def test_cpu_qwen_and_cuda_sam_failure() -> None:
    qwen, cuda = Detector(), Detector(fails=True)
    labelers = Labelers(qwen, cuda)
    await labelers.detect([], "cpu")
    await labelers.detect([], "cuda")
    assert qwen.calls == 2 and cuda.calls == 1
    with pytest.raises(RuntimeError):
        await labelers.detect([], "none")


async def test_sam_unknown_gets_qwen_name_with_original_mask_and_box() -> None:
    unknown = Detection("other", 0.8, (0.1, 0.1, 0.6, 0.6), [[True]])
    sam = Detector([FrameDetections(0, [unknown])])
    qwen = Detector([FrameDetections(0, [Detection("sofa", 0.9, (0.1, 0.1, 0.6, 0.6))])])
    result = await Labelers(qwen, sam).detect([], "cuda")
    detection = result[0].detections[0]
    assert detection.label == "sofa" and detection.mask == unknown.mask
    assert detection.box == unknown.box


async def test_gemini_only_relabels_low_confidence_without_changing_dimensions() -> None:
    detector = Detector(
        [
            FrameDetections(
                0,
                [
                    Detection("table", 0.9, (0, 0, 0.5, 0.5)),
                    Detection("other", 0.2, (0.5, 0, 1, 0.5)),
                ],
            )
        ]
    )
    namer = Namer()
    layout = Layout([], [], 3, np.eye(4), np.empty((0, 3)), True)
    boxes, reason, warning = await label_objects(
        Labelers(qwen=detector, gemini=namer),
        [],
        reconstruction(),
        layout,
        1,
        "cpu",
        WorkerSettings(),
    )
    assert reason == "low_confidence" and warning is None
    assert len(namer.seen) == 1 and len(boxes) == 2
    assert boxes[0].label == "table" and boxes[1].label == "chair"
    assert boxes[1].minimum == namer.seen[0].minimum
    assert boxes[1].maximum == namer.seen[0].maximum


async def test_local_unavailable_uses_measured_candidates_for_gemini() -> None:
    points = np.random.default_rng(2).uniform([1, 0.3, 1], [2, 1.5, 2], (1000, 3))
    layout = Layout([], [], 3, np.eye(4), points, True)
    namer = Namer()
    boxes, reason, warning = await label_objects(
        Labelers(gemini=namer), [], reconstruction(), layout, 1.2, "cpu", WorkerSettings()
    )
    assert reason == "labeler_unavailable" and warning is None
    assert len(namer.seen) == 1 and boxes[0].label == "chair"
    assert boxes[0].minimum == namer.seen[0].minimum
    assert boxes[0].maximum[0] == pytest.approx(2.4, abs=0.1)


async def test_no_gemini_keeps_measurements_for_review() -> None:
    detector = Detector([FrameDetections(0, [Detection("other", 0.1, (0, 0, 0.5, 0.5))])])
    layout = Layout([], [], 3, np.eye(4), np.empty((0, 3)), True)
    boxes, reason, warning = await label_objects(
        Labelers(qwen=detector), [], reconstruction(), layout, 1, "cpu", WorkerSettings()
    )
    assert reason == "low_confidence" and warning and len(boxes) == 1


def test_factory_does_not_import_models_and_rejects_cloud_ollama() -> None:
    assert build_labelers(WorkerSettings(), "cpu").sam_cuda is None
    assert build_labelers(WorkerSettings(), "cuda").sam_cuda is not None
    assert build_labelers(WorkerSettings(sam3_openvino_model_dir="/models"), "cpu").sam_openvino
    with pytest.raises(ValueError, match="Cloud"):
        build_labelers(WorkerSettings(ollama_model="qwen3-vl:235b-cloud"), "cpu")


def test_scale_thresholds_are_configurable_and_ordered() -> None:
    settings = WorkerSettings(recon_scale_accept=0.05, recon_scale_reject=0.15)
    assert settings.recon_scale_reject == 0.15
    with pytest.raises(ValueError, match="must be below"):
        WorkerSettings(recon_scale_accept=0.3, recon_scale_reject=0.2)
