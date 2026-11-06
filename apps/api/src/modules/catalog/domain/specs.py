from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

Meters = Annotated[float, Field(gt=0, le=100)]
Vector3 = tuple[float, float, float]


class DeviceSpecs(BaseModel):
    """Geometry every catalog item needs so it can be placed and analysed in a scene."""

    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, serialize_by_alias=True, extra="allow"
    )

    size: tuple[Meters, Meters, Meters]
    anchor: Vector3 = (0.0, 0.0, 0.0)
    forward: Vector3 = (0.0, 0.0, 1.0)


class CameraSpecs(DeviceSpecs):
    horizontal_fov: Annotated[float, Field(gt=0, le=360)]
    vertical_fov: Annotated[float, Field(gt=0, le=180)]
    range: Meters
