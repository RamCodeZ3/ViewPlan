import base64
from dataclasses import dataclass

import httpx
from pydantic import BaseModel, ConfigDict, Field

from modules.generation.domain.detections import Detection, FrameDetections
from modules.generation.domain.entities import ImageInput


class BoxResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    label: str = Field(min_length=1, max_length=64)
    confidence: float = Field(ge=0, le=1)
    box: tuple[float, float, float, float]


class DetectionsResponse(BaseModel):
    detections: list[BoxResponse] = Field(max_length=100)


@dataclass(frozen=True, slots=True)
class OllamaQwenLabeler:
    url: str = "http://localhost:11434"
    model: str = "qwen3-vl:8b"
    timeout_seconds: float = 120
    transport: httpx.AsyncBaseTransport | None = None

    def __post_init__(self) -> None:
        if "-cloud" in self.model.casefold():
            raise ValueError("Cloud Ollama models are not allowed for local labeling")

    async def label(self, frames: list[ImageInput], categories: list[str]) -> list[FrameDetections]:
        result = []
        async with httpx.AsyncClient(
            timeout=self.timeout_seconds, transport=self.transport
        ) as client:
            for index, image in enumerate(frames):
                response = await client.post(
                    self.url.rstrip("/") + "/api/chat",
                    json={
                        "model": self.model,
                        "stream": False,
                        "format": DetectionsResponse.model_json_schema(),
                        "options": {"temperature": 0},
                        "messages": [
                            {
                                "role": "user",
                                "content": "Detect visible furniture. Return JSON detections with "
                                "label, confidence and normalized [left,top,right,bottom] box "
                                f"in [0,1]. Categories: {', '.join(categories)}. "
                                "Use other for unknown objects. Exclude walls, floor and ceiling.",
                                "images": [base64.b64encode(image.data).decode()],
                            }
                        ],
                    },
                )
                response.raise_for_status()
                parsed = DetectionsResponse.model_validate_json(
                    response.json()["message"]["content"]
                )
                result.append(
                    FrameDetections(
                        index, [Detection(d.label, d.confidence, d.box) for d in parsed.detections]
                    )
                )
        return result
