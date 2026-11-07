from collections.abc import Iterable
from typing import Protocol
from uuid import UUID

from shared.pagination import Page, PageRequest

from .entities import Room, RoomInstallationSummary


class RoomRepository(Protocol):
    async def get(self, room_id: UUID) -> Room | None: ...

    async def add(self, room: Room) -> None: ...

    async def save(self, room: Room) -> None: ...

    async def list_by_project(self, project_id: UUID, page: PageRequest) -> Page[Room]: ...

    async def count_by_projects(self, project_ids: Iterable[UUID]) -> dict[UUID, int]: ...


class ProjectReader(Protocol):
    async def exists(self, project_id: UUID) -> bool: ...


class InstallationSummaryReader(Protocol):
    async def summaries(self, room_ids: Iterable[UUID]) -> dict[UUID, RoomInstallationSummary]: ...


class ModelUrlSigner(Protocol):
    async def presigned_url(self, key: str, expires_in: int = 3600) -> str: ...
