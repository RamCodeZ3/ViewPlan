from dataclasses import replace

import numpy as np
import pytest
from modules.generation.domain.detections import Detection, FrameDetections, MeasuredBox
from modules.generation.domain.reconstruction import ReconstructedFrame, Reconstruction

from layout import Layout
from objects import extend_to_floor, merge_boxes, project_detections, room_objects, unlabelled_boxes


def reconstruction() -> Reconstruction:
    pose = np.eye(4)
    pose[:3, 3] = [0, -4, 0]
    return Reconstruction(
        [
            ReconstructedFrame(
                np.full((6, 6), 2.0).tolist(),
                pose.tolist(),
                [[2.0, 0, 0], [0, 2.0, 0], [0, 0, 1.0]],
            )
        ]
    )


def test_projection_uses_intrinsics_pose_transform_and_scale() -> None:
    transform = np.eye(4)
    transform[:3, 3] = [1, 0, 5]
    boxes = project_detections(
        reconstruction(),
        [
            FrameDetections(
                0,
                [
                    Detection("table", 0.8, (0.0, 0.0, 0.5, 0.5)),
                ],
            )
        ],
        transform,
        2,
    )
    assert len(boxes) == 1
    assert boxes[0].minimum == pytest.approx((2, 4, 6), abs=0.1)
    assert boxes[0].maximum == pytest.approx((6, 8, 6.05), abs=0.1)
    obj = room_objects(boxes)[0]
    assert obj.type == "table"
    assert obj.size[2] == pytest.approx(8, abs=0.1)
    assert obj.position[0] == pytest.approx(4)


def test_masks_filter_projection_and_invalid_depth_is_ignored() -> None:
    frame = reconstruction()
    mask = np.zeros((6, 6), dtype=bool)
    mask[:2, :2] = True
    detection = Detection("chair", 0.9, (0, 0, 1, 1), mask.tolist())
    box = project_detections(frame, [FrameDetections(0, [detection])], np.eye(4))[0]
    assert box.maximum[0] < 1.1
    invalid = replace(frame.frames[0], depth=np.zeros((6, 6)).tolist())
    assert (
        project_detections(Reconstruction([invalid]), [FrameDetections(0, [detection])], np.eye(4))
        == []
    )
    with pytest.raises(ValueError, match="unknown frame"):
        project_detections(frame, [FrameDetections(2, [detection])], np.eye(4))


def test_merge_transitive_same_label_only_then_extend_to_floor() -> None:
    a = MeasuredBox("chair", 0.9, (0, 1, 0), (1, 2, 1))
    b = MeasuredBox("chair", 0.6, (0.5, 1, 0), (1.5, 2, 1))
    c = MeasuredBox("chair", 0.7, (1.2, 1, 0), (2, 2, 1))
    other = replace(a, label="table")
    merged = merge_boxes([a, c, b, other])
    assert len(merged) == 2
    chair = next(box for box in merged if box.label == "chair")
    assert chair.minimum == (0, 1, 0) and chair.maximum == (2, 2, 1)
    assert extend_to_floor(chair).minimum == (0, 0, 0)
    assert extend_to_floor(chair).maximum == chair.maximum
    assert len(merge_boxes([a, replace(a, minimum=(3, 1, 0), maximum=(4, 2, 1))])) == 2


def test_geometry_candidates_need_no_local_labeler() -> None:
    points = np.random.default_rng(2).uniform([1, 0.3, 1], [2, 1.5, 2], (1000, 3))
    layout = Layout([], [], 2.7, np.eye(4), points, True)
    boxes = unlabelled_boxes(layout)
    assert len(boxes) == 1
    assert boxes[0].label == "other"
    assert boxes[0].minimum == pytest.approx((1, 0.3, 1), abs=0.08)
