from typing import Protocol
from uuid import UUID

from shared.pagination import Page, PageRequest

from .entities import Room


class RoomRepository(Protocol):
    async def get(self, room_id: UUID) -> Room | None: ...

    async def add(self, room: Room) -> None: ...

    async def save(self, room: Room) -> None: ...

    async def list_by_project(self, project_id: UUID, page: PageRequest) -> Page[Room]: ...


class ProjectReader(Protocol):
    async def exists(self, project_id: UUID) -> bool: ...


class ModelUrlSigner(Protocol):
    async def presigned_url(self, key: str, expires_in: int = 3600) -> str: ...
