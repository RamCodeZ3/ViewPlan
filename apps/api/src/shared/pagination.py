import base64
import binascii
import json
from dataclasses import dataclass
from datetime import datetime
from typing import TypeVar
from uuid import UUID

from .errors import InvalidInputError
from .schemas import ApiModel

T = TypeVar("T")

DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 100


class InvalidCursor(InvalidInputError):
    code = "invalid_cursor"


@dataclass(frozen=True, slots=True)
class Cursor:
    created_at: datetime
    id: UUID

    def encode(self) -> str:
        raw = json.dumps({"t": self.created_at.isoformat(), "id": str(self.id)})
        return base64.urlsafe_b64encode(raw.encode()).decode().rstrip("=")

    @classmethod
    def decode(cls, value: str) -> "Cursor":
        try:
            padded = value + "=" * (-len(value) % 4)
            data = json.loads(base64.urlsafe_b64decode(padded))
            return cls(created_at=datetime.fromisoformat(data["t"]), id=UUID(data["id"]))
        except (binascii.Error, ValueError, KeyError, TypeError) as error:
            raise InvalidCursor("The pagination cursor is malformed") from error


@dataclass(frozen=True, slots=True)
class PageRequest:
    limit: int = DEFAULT_PAGE_SIZE
    after: Cursor | None = None


@dataclass(frozen=True, slots=True)
class Page[T]:
    items: list[T]
    next_cursor: Cursor | None


class PageResponse[T](ApiModel):
    items: list[T]
    next_cursor: str | None = None


def page_request(cursor: str | None, limit: int) -> PageRequest:
    return PageRequest(limit=limit, after=Cursor.decode(cursor) if cursor else None)
