import pytest
from pydantic import ValidationError

from modules.rooms.domain.room_spec import RoomSpec
from tests.specs import load_fixture


def test_sample_spec_is_valid() -> None:
    spec = RoomSpec.model_validate(load_fixture("valid/rectangular-room.json"))

    assert spec.walls[0].length == pytest.approx(5.0)
    assert [opening.id for opening in spec.openings] == ["o1", "o2"]


@pytest.mark.parametrize(
    ("fixture", "message"),
    [
        ("semantic-invalid/unknown-wall.json", "unknown walls"),
        ("semantic-invalid/opening-overflows-wall.json", "wall w1 is 5.00 m long"),
        ("semantic-invalid/duplicate-wall-ids.json", "Duplicate wall ids"),
        ("semantic-invalid/opening-above-ceiling.json", "room is 2.70 m high"),
    ],
)
def test_cross_field_rules(fixture: str, message: str) -> None:
    with pytest.raises(ValidationError, match=message):
        RoomSpec.model_validate(load_fixture(fixture))


def test_zero_length_wall_is_rejected() -> None:
    data = load_fixture("valid/minimal-triangle.json")
    data["walls"][0]["end"] = data["walls"][0]["start"]

    with pytest.raises(ValidationError, match="zero length"):
        RoomSpec.model_validate(data)
