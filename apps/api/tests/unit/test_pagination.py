from datetime import UTC, datetime
from uuid import uuid4

import pytest

from shared.pagination import Cursor, InvalidCursor


def test_cursor_round_trips() -> None:
    cursor = Cursor(created_at=datetime(2026, 1, 2, 3, 4, 5, tzinfo=UTC), id=uuid4())

    assert Cursor.decode(cursor.encode()) == cursor


@pytest.mark.parametrize("value", ["not-a-cursor", "eyJ4IjoxfQ", "%%%"])
def test_malformed_cursor_is_rejected(value: str) -> None:
    with pytest.raises(InvalidCursor):
        Cursor.decode(value)
