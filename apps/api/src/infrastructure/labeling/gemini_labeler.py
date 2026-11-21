import json
from collections.abc import Sequence
from dataclasses import asdict, dataclass

from google import genai
from google.genai import types
from pydantic import BaseModel, ConfigDict, Field

from modules.generation.domain.detections import MeasuredBox
from modules.generation.domain.entities import ImageInput


class NamedBox(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: int = Field(ge=0)
    label: str = Field(min_length=1, max_length=64)


class NamesResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    boxes: list[NamedBox]


@dataclass(frozen=True, slots=True)
class GeminiLabeler:
    client: genai.Client
    models: Sequence[str]

    async def name_boxes(
        self, frames: list[ImageInput], boxes: list[MeasuredBox], categories: list[str]
    ) -> list[str]:
        if not boxes:
            return []
        parts = [
            types.Part.from_bytes(data=frame.data, mime_type=frame.content_type) for frame in frames
        ]
        parts.append(
            types.Part.from_text(
                text=(
                    "Name these already measured 3D boxes in a Y-up room, in meters. "
                    "Return only their integer id and a category label. Never change measurements. "
                    f"Allowed labels: {json.dumps(categories)}. Boxes: "
                    + json.dumps([{"id": i, **asdict(box)} for i, box in enumerate(boxes)])
                )
            )
        )
        last_error: Exception | None = None
        for model in self.models:
            try:
                response = await self.client.aio.models.generate_content(
                    model=model,
                    contents=types.Content(role="user", parts=parts),
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        response_json_schema=NamesResponse.model_json_schema(),
                        temperature=0,
                    ),
                )
                parsed = NamesResponse.model_validate_json(response.text or "")
                names = {box.id: box.label for box in parsed.boxes}
                if len(parsed.boxes) != len(boxes) or set(names) != set(range(len(boxes))):
                    raise ValueError("Gemini must name each measured box exactly once")
                if any(name not in categories for name in names.values()):
                    raise ValueError("Gemini returned an unknown category")
                return [names[i] for i in range(len(boxes))]
            except Exception as error:
                last_error = error
        raise RuntimeError("Gemini object labeling is unavailable") from last_error
