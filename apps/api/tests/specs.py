import json
from pathlib import Path
from typing import Any

from modules.rooms.domain.room_spec import RoomSpec

FIXTURES = Path(__file__).resolve().parents[3] / "packages" / "room-spec" / "fixtures"


def load_fixture(name: str) -> dict[str, Any]:
    data: dict[str, Any] = json.loads((FIXTURES / name).read_text())
    return data


def sample_spec() -> RoomSpec:
    return RoomSpec.model_validate(load_fixture("valid/rectangular-room.json"))
