from collections.abc import Iterable
from typing import Protocol
from uuid import UUID

from .entities import Installation


class InstallationRepository(Protocol):
    async def get_by_room(self, room_id: UUID) -> Installation | None: ...

    async def list_by_rooms(self, room_ids: Iterable[UUID]) -> list[Installation]: ...

    async def add(self, installation: Installation) -> None:
        """Insert the first version. Raises StaleInstallation if one already exists."""
        ...

    async def save(self, installation: Installation, expected_version: int) -> None:
        """Persist only if the stored version equals expected_version, else StaleInstallation."""
        ...


class RoomReader(Protocol):
    async def exists(self, room_id: UUID) -> bool: ...


class CatalogReader(Protocol):
    async def missing(self, slugs: Iterable[str]) -> set[str]: ...
