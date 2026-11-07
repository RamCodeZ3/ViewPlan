from collections.abc import Iterable
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from ..domain.entities import Installation
from ..domain.errors import StaleInstallation
from .mappers import to_entity, to_model
from .models import InstallationModel


class SqlAlchemyInstallationRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_room(self, room_id: UUID) -> Installation | None:
        model = await self._session.scalar(
            select(InstallationModel).where(InstallationModel.room_id == room_id)
        )
        return to_entity(model) if model else None

    async def list_by_rooms(self, room_ids: Iterable[UUID]) -> list[Installation]:
        models = await self._session.scalars(
            select(InstallationModel).where(InstallationModel.room_id.in_(list(room_ids)))
        )
        return [to_entity(model) for model in models]

    async def add(self, installation: Installation) -> None:
        model = to_model(installation)
        try:
            async with self._session.begin_nested():
                self._session.add(model)
        except IntegrityError as error:
            raise StaleInstallation(installation.room_id, 0) from error
        await self._session.refresh(model)
        installation.updated_at = model.updated_at

    async def save(self, installation: Installation, expected_version: int) -> None:
        updated_at = await self._session.scalar(
            update(InstallationModel)
            .where(
                InstallationModel.room_id == installation.room_id,
                InstallationModel.version == expected_version,
            )
            .values(
                scene=installation.scene.model_dump(mode="json"),
                version=installation.version,
                updated_at=func.now(),
            )
            .returning(InstallationModel.updated_at)
            .execution_options(synchronize_session=False)
        )
        if updated_at is None:
            raise StaleInstallation(installation.room_id, expected_version)
        installation.updated_at = updated_at
