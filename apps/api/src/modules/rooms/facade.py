"""Public entry point for other modules. They must not import anything else from here."""

from collections.abc import Iterable
from dataclasses import dataclass
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from shared.types import CallerOwnedTransaction

from .application.commands import CompleteRoomGenerationCommand, UpdateRoomSpecCommand
from .application.use_cases import (
    CompleteRoomGeneration,
    CountRoomsByProject,
    FailRoomGeneration,
    GetRoom,
    StartRoomGeneration,
    UpdateRoomSpec,
)
from .domain.errors import RoomNotFound
from .domain.room_spec import RoomSpec
from .infrastructure.repository import SqlAlchemyRoomRepository


@dataclass(frozen=True, slots=True)
class RoomSummary:
    id: UUID
    spec: RoomSpec | None
    model_key: str | None


class RoomsFacade:
    def __init__(self, session: AsyncSession) -> None:
        self._rooms = SqlAlchemyRoomRepository(session)
        self._transaction = CallerOwnedTransaction()

    async def room_counts(self, project_ids: Iterable[UUID]) -> dict[UUID, int]:
        return await CountRoomsByProject(self._rooms).execute(project_ids)

    async def find(self, room_id: UUID) -> RoomSummary | None:
        try:
            room = await GetRoom(self._rooms).execute(room_id)
        except RoomNotFound:
            return None
        return RoomSummary(id=room.id, spec=room.spec, model_key=room.model_key)

    async def replace_spec(self, room_id: UUID, spec: RoomSpec) -> None:
        await UpdateRoomSpec(self._rooms, self._transaction).execute(
            UpdateRoomSpecCommand(room_id=room_id, spec=spec)
        )

    async def start_generation(self, room_id: UUID) -> None:
        await StartRoomGeneration(self._rooms, self._transaction).execute(room_id)

    async def complete_generation(self, room_id: UUID, model_key: str) -> None:
        await CompleteRoomGeneration(self._rooms, self._transaction).execute(
            CompleteRoomGenerationCommand(room_id=room_id, model_key=model_key)
        )

    async def fail_generation(self, room_id: UUID) -> None:
        await FailRoomGeneration(self._rooms, self._transaction).execute(room_id)
