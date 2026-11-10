import json
import sys
from dataclasses import asdict
from pathlib import Path

from modules.generation.domain.detections import Detection, FrameDetections

from .local_sam import LocalSamLabeler


class Sam3CudaLabeler(LocalSamLabeler):
    def __init__(self, timeout_seconds: float = 120) -> None:
        super().__init__("cuda", timeout_seconds)


def _run(root: Path) -> None:
    import torch
    from PIL import Image
    from sam3.model.sam3_image_processor import Sam3Processor
    from sam3.model_builder import build_sam3_image_model

    request = json.loads((root / "request.json").read_text())
    processor = Sam3Processor(build_sam3_image_model(device="cuda"))
    result = []
    with torch.inference_mode():
        for index, path in enumerate(sorted(root.glob("*.jpg"))):
            image = Image.open(path).convert("RGB")
            state = processor.set_image(image)
            detections = []
            for category in request["categories"]:
                output = processor.set_text_prompt(
                    state=state,
                    prompt=category if category != "other" else "furniture",
                )
                for box, score, mask in zip(
                    output["boxes"], output["scores"], output["masks"], strict=True
                ):
                    normalized = box.detach().cpu().tolist()
                    normalized = [
                        v / (image.width if i % 2 == 0 else image.height)
                        for i, v in enumerate(normalized)
                    ]
                    normalized = tuple(max(0.0, min(1.0, v)) for v in normalized)
                    if normalized[0] >= normalized[2] or normalized[1] >= normalized[3]:
                        continue
                    detections.append(
                        Detection(
                            category,
                            float(score),
                            normalized,
                            (mask.detach().cpu().squeeze() > 0.5).tolist(),
                        )
                    )
            result.append(asdict(FrameDetections(index, detections)))
    (root / "result.json").write_text(json.dumps(result))


if __name__ == "__main__":
    _run(Path(sys.argv[1]))
