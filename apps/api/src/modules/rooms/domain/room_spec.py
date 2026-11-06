import math
from collections import Counter
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Meters = Annotated[float, Field(gt=0, le=100)]
Point = tuple[float, float]
Id = Annotated[str, Field(min_length=1, max_length=64)]


class SpecModel(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class Dimensions(SpecModel):
    width: Meters
    length: Meters
    height: Meters


class Wall(SpecModel):
    id: Id
    start: Point
    end: Point
    thickness: Meters = 0.15

    @property
    def length(self) -> float:
        return math.dist(self.start, self.end)


class Opening(SpecModel):
    id: Id
    type: Literal["door", "window"]
    wall: Id
    offset: Annotated[float, Field(ge=0)]
    width: Meters
    height: Meters
    sill: Annotated[float, Field(ge=0)] = 0


class RoomObject(SpecModel):
    id: Id
    type: Annotated[str, Field(min_length=1, max_length=64)]
    position: Point
    size: tuple[Meters, Meters, Meters]
    rotation: float = 0


_FIT_TOLERANCE = 1e-6


def _duplicates(ids: list[str]) -> list[str]:
    return sorted(item for item, count in Counter(ids).items() if count > 1)


class RoomSpec(SpecModel):
    version: Literal[1]
    dimensions: Dimensions
    walls: Annotated[list[Wall], Field(min_length=3)]
    openings: list[Opening] = Field(default_factory=list)
    objects: list[RoomObject] = Field(default_factory=list)

    @model_validator(mode="after")
    def ids_are_unique(self) -> "RoomSpec":
        for label, ids in (
            ("wall", [wall.id for wall in self.walls]),
            ("opening", [opening.id for opening in self.openings]),
            ("object", [obj.id for obj in self.objects]),
        ):
            if duplicated := _duplicates(ids):
                raise ValueError(f"Duplicate {label} ids: {duplicated}")
        return self

    @model_validator(mode="after")
    def walls_have_length(self) -> "RoomSpec":
        degenerate = [wall.id for wall in self.walls if wall.length <= _FIT_TOLERANCE]
        if degenerate:
            raise ValueError(f"Walls with zero length: {degenerate}")
        return self

    @model_validator(mode="after")
    def openings_fit_their_walls(self) -> "RoomSpec":
        walls = {wall.id: wall for wall in self.walls}
        missing = sorted({opening.wall for opening in self.openings} - walls.keys())
        if missing:
            raise ValueError(f"Openings reference unknown walls: {missing}")

        for opening in self.openings:
            wall = walls[opening.wall]
            if opening.offset + opening.width > wall.length + _FIT_TOLERANCE:
                raise ValueError(
                    f"Opening {opening.id} ends at {opening.offset + opening.width:.2f} m "
                    f"but wall {wall.id} is {wall.length:.2f} m long"
                )
            if opening.sill + opening.height > self.dimensions.height + _FIT_TOLERANCE:
                raise ValueError(
                    f"Opening {opening.id} reaches {opening.sill + opening.height:.2f} m "
                    f"but the room is {self.dimensions.height:.2f} m high"
                )
        return self
