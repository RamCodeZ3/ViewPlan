import itertools
import math
from collections import Counter
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, model_validator
from pydantic.alias_generators import to_camel

Vector3 = tuple[float, float, float]
Id = Annotated[str, Field(min_length=1, max_length=64)]


class SceneModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        serialize_by_alias=True,
        extra="forbid",
        frozen=True,
    )


class Device(SceneModel):
    id: Id
    catalog_id: Id
    position: Vector3
    rotation: Vector3 = Field(default=(0.0, 0.0, 0.0), description="Euler angles in degrees")
    fov: Annotated[float, Field(gt=0, le=360)] | None = None
    range: Annotated[float, Field(gt=0, le=100)] | None = None


class Cable(SceneModel):
    id: Id
    from_: Id = Field(alias="from")
    to: Id
    path: Annotated[list[Vector3], Field(min_length=2)]
    waypoints: list[Vector3] = Field(default_factory=list)

    @property
    def length(self) -> float:
        return sum(math.dist(start, end) for start, end in itertools.pairwise(self.path))


def _duplicates(ids: list[str]) -> list[str]:
    return sorted(item for item, count in Counter(ids).items() if count > 1)


class Scene(SceneModel):
    devices: list[Device] = Field(default_factory=list)
    cables: list[Cable] = Field(default_factory=list)

    @model_validator(mode="after")
    def references_are_consistent(self) -> "Scene":
        if duplicated := _duplicates([device.id for device in self.devices]):
            raise ValueError(f"Duplicate device ids: {duplicated}")
        if duplicated := _duplicates([cable.id for cable in self.cables]):
            raise ValueError(f"Duplicate cable ids: {duplicated}")

        device_ids = {device.id for device in self.devices}
        dangling = sorted(
            {end for cable in self.cables for end in (cable.from_, cable.to)} - device_ids
        )
        if dangling:
            raise ValueError(f"Cables reference unknown devices: {dangling}")
        return self

    @property
    def cable_length(self) -> float:
        return sum(cable.length for cable in self.cables)

    @property
    def catalog_ids(self) -> set[str]:
        return {device.catalog_id for device in self.devices}
