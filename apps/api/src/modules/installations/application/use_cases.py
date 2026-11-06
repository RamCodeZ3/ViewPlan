from dataclasses import dataclass
from uuid import UUID

from shared.types import UnitOfWork

from ..domain.entities import Installation
from ..domain.errors import RoomNotFound, StaleInstallation, UnknownCatalogItems
from ..domain.ports import CatalogReader, InstallationRepository, RoomReader
from .commands import SaveInstallationCommand


@dataclass(frozen=True, slots=True)
class GetInstallation:
    installations: InstallationRepository
    rooms: RoomReader

    async def execute(self, room_id: UUID) -> Installation:
        if not await self.rooms.exists(room_id):
            raise RoomNotFound(room_id)
        return await self.installations.get_by_room(room_id) or Installation.empty(room_id)


@dataclass(frozen=True, slots=True)
class SaveInstallation:
    installations: InstallationRepository
    rooms: RoomReader
    catalog: CatalogReader
    uow: UnitOfWork

    async def execute(self, command: SaveInstallationCommand) -> Installation:
        if not await self.rooms.exists(command.room_id):
            raise RoomNotFound(command.room_id)
        if missing := await self.catalog.missing(command.scene.catalog_ids):
            raise UnknownCatalogItems(missing)

        installation = await self.installations.get_by_room(command.room_id)
        current = installation or Installation.empty(command.room_id)
        if current.version != command.expected_version:
            raise StaleInstallation(command.room_id, command.expected_version)

        current.replace_scene(command.scene)
        if installation is None:
            await self.installations.add(current)
        else:
            await self.installations.save(current, command.expected_version)
        await self.uow.commit()
        return current
