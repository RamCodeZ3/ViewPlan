from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from uuid import UUID

from shared.pagination import Page
from shared.types import UnitOfWork

from ..domain.entities import Room, RoomInstallationSummary
from ..domain.errors import ProjectNotFound, RoomNotFound
from ..domain.ports import InstallationSummaryReader, ProjectReader, RoomRepository
from .commands import (
    CompleteRoomGenerationCommand,
    CreateRoomCommand,
    FurniturePlacement,
    FurniturePose,
    ListRoomsQuery,
    UpdateRoomSpecCommand,
)


async def _load(rooms: RoomRepository, room_id: UUID, *, for_update: bool = False) -> Room:
    room = await rooms.get(room_id, for_update=for_update)
    if room is None:
        raise RoomNotFound(room_id)
    return room


@dataclass(frozen=True, slots=True)
class CreateRoom:
    rooms: RoomRepository
    projects: ProjectReader
    uow: UnitOfWork

    async def execute(self, command: CreateRoomCommand) -> Room:
        if not await self.projects.exists(command.project_id):
            raise ProjectNotFound(command.project_id)

        room = Room.create(project_id=command.project_id, name=command.name)
        await self.rooms.add(room)
        await self.uow.commit()
        return room


@dataclass(frozen=True, slots=True)
class GetRoom:
    rooms: RoomRepository

    async def execute(self, room_id: UUID) -> Room:
        return await _load(self.rooms, room_id)


@dataclass(frozen=True, slots=True)
class DeleteRoom:
    rooms: RoomRepository
    projects: ProjectReader
    uow: UnitOfWork

    async def execute(self, room_id: UUID, owner_id: str) -> None:
        room = await _load(self.rooms, room_id, for_update=True)
        if not await self.projects.is_owned_by(room.project_id, owner_id):
            raise RoomNotFound(room_id)
        await self.rooms.delete(room_id)
        await self.uow.commit()


@dataclass(frozen=True, slots=True)
class ListRooms:
    rooms: RoomRepository
    projects: ProjectReader

    async def execute(self, query: ListRoomsQuery) -> Page[Room]:
        if not await self.projects.exists(query.project_id):
            raise ProjectNotFound(query.project_id)
        return await self.rooms.list_by_project(query.project_id, query.page)


@dataclass(frozen=True, slots=True)
class CountRoomsByProject:
    rooms: RoomRepository

    async def execute(self, project_ids: Iterable[UUID]) -> dict[UUID, int]:
        ids = set(project_ids)
        if not ids:
            return {}
        counts = await self.rooms.count_by_projects(ids)
        return {project_id: counts.get(project_id, 0) for project_id in ids}


@dataclass(frozen=True, slots=True)
class SummarizeRooms:
    installations: InstallationSummaryReader

    async def execute(self, rooms: Sequence[Room]) -> dict[UUID, RoomInstallationSummary]:
        if not rooms:
            return {}
        found = await self.installations.summaries(room.id for room in rooms)
        return {room.id: found.get(room.id, RoomInstallationSummary()) for room in rooms}


@dataclass(frozen=True, slots=True)
class UpdateRoomSpec:
    rooms: RoomRepository
    uow: UnitOfWork

    async def execute(self, command: UpdateRoomSpecCommand) -> Room:
        room = await _load(self.rooms, command.room_id, for_update=True)
        room.replace_spec(command.spec)
        await self.rooms.save(room)
        await self.uow.commit()
        return room


@dataclass(frozen=True, slots=True)
class EditRoomFurniture:
    rooms: RoomRepository
    uow: UnitOfWork

    async def execute(
        self, room_id: UUID, object_id: str, edit: FurniturePlacement | FurniturePose
    ) -> Room:
        room = await _load(self.rooms, room_id, for_update=True)
        if isinstance(edit, FurniturePose):
            room.move_furniture(object_id, edit.position, edit.rotation)
        else:
            room.set_furniture_placement(object_id, edit.placed)
        await self.rooms.save(room)
        await self.uow.commit()
        return room


@dataclass(frozen=True, slots=True)
class StartRoomGeneration:
    rooms: RoomRepository
    uow: UnitOfWork

    async def execute(self, room_id: UUID) -> Room:
        room = await _load(self.rooms, room_id, for_update=True)
        room.start_generation()
        await self.rooms.save(room)
        await self.uow.commit()
        return room


@dataclass(frozen=True, slots=True)
class CompleteRoomGeneration:
    rooms: RoomRepository
    uow: UnitOfWork

    async def execute(self, command: CompleteRoomGenerationCommand) -> Room:
        room = await _load(self.rooms, command.room_id, for_update=True)
        room.complete_generation()
        await self.rooms.save(room)
        await self.uow.commit()
        return room


@dataclass(frozen=True, slots=True)
class FailRoomGeneration:
    rooms: RoomRepository
    uow: UnitOfWork

    async def execute(self, room_id: UUID) -> Room:
        room = await _load(self.rooms, room_id, for_update=True)
        room.fail_generation()
        await self.rooms.save(room)
        await self.uow.commit()
        return room
