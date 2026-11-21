import json
import sys
from dataclasses import asdict
from pathlib import Path

from modules.generation.domain.detections import Detection, FrameDetections

from .local_sam import LocalSamLabeler


class Sam3OpenVinoLabeler(LocalSamLabeler):
    def __init__(self, model_dir: str, timeout_seconds: float = 120) -> None:
        super().__init__("openvino", timeout_seconds, model_dir)


def _run(root: Path) -> None:
    from instantlearn.data import Category, Sample
    from instantlearn.device import get_supported_device
    from instantlearn.models import SAM3OpenVINO
    from instantlearn.models.sam3 import Sam3PromptMode
    from PIL import Image

    request = json.loads((root / "request.json").read_text())
    model = SAM3OpenVINO(
        model_dir=request["model_dir"],
        device=get_supported_device("cpu"),
        prompt_mode=Sam3PromptMode.CLASSIC,
    )
    categories = [Category(i, name) for i, name in enumerate(request["categories"])]
    result = []
    for index, path in enumerate(sorted(root.glob("*.jpg"))):
        image = Image.open(path)
        prediction = model.predict([Sample(image_path=str(path), categories=categories)])[0]
        if prediction.boxes is None:
            raise RuntimeError("SAM OpenVINO returned no boxes")
        detections = []
        for box, score, label, mask in zip(
            prediction.boxes,
            prediction.scores,
            prediction.label_names,
            prediction.masks,
            strict=True,
        ):
            normalized = tuple(
                float(v) / (image.width if i % 2 == 0 else image.height) for i, v in enumerate(box)
            )
            detections.append(
                Detection(
                    label,
                    float(score),
                    (normalized[0], normalized[1], normalized[2], normalized[3]),
                    mask.astype(bool).tolist(),
                )
            )
        result.append(asdict(FrameDetections(index, detections)))
    (root / "result.json").write_text(json.dumps(result))


if __name__ == "__main__":
    _run(Path(sys.argv[1]))
