"""The JSON Schema in packages/room-spec is the source of truth; Pydantic must agree with it."""

import json
from pathlib import Path

import pytest
from jsonschema import Draft202012Validator
from pydantic import ValidationError

from modules.rooms.domain.room_spec import RoomSpec
from tests.specs import FIXTURES

SCHEMA = json.loads((FIXTURES.parent / "room-spec.schema.json").read_text())
VALIDATOR = Draft202012Validator(SCHEMA)


def _fixtures(folder: str) -> list[Path]:
    return sorted((FIXTURES / folder).glob("*.json"))


def test_schema_is_valid_json_schema() -> None:
    Draft202012Validator.check_schema(SCHEMA)


@pytest.mark.parametrize("path", _fixtures("valid"), ids=lambda p: p.stem)
def test_valid_fixtures_pass_both(path: Path) -> None:
    data = json.loads(path.read_text())

    VALIDATOR.validate(data)
    RoomSpec.model_validate(data)


@pytest.mark.parametrize("path", _fixtures("invalid"), ids=lambda p: p.stem)
def test_invalid_fixtures_fail_both(path: Path) -> None:
    data = json.loads(path.read_text())

    assert not VALIDATOR.is_valid(data)
    with pytest.raises(ValidationError):
        RoomSpec.model_validate(data)


@pytest.mark.parametrize("path", _fixtures("semantic-invalid"), ids=lambda p: p.stem)
def test_semantic_fixtures_pass_schema_but_fail_pydantic(path: Path) -> None:
    data = json.loads(path.read_text())

    VALIDATOR.validate(data)
    with pytest.raises(ValidationError):
        RoomSpec.model_validate(data)


def test_serialized_spec_matches_schema() -> None:
    spec = RoomSpec.model_validate(json.loads(_fixtures("valid")[0].read_text()))

    VALIDATOR.validate(spec.model_dump(mode="json"))


def test_top_level_properties_match() -> None:
    pydantic_schema = RoomSpec.model_json_schema()

    assert set(pydantic_schema["properties"]) == set(SCHEMA["properties"])
    assert set(pydantic_schema["required"]) == set(SCHEMA["required"])
