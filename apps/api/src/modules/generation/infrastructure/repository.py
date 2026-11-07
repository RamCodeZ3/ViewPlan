from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from ..domain.entities import Generation
from ..domain.errors import GenerationNotFound
from .mappers import apply_to_model, to_entity, to_model
from .models import GenerationModel


class SqlAlchemyGenerationRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get(self, generation_id: UUID) -> Generation | None:
        model = await self._session.get(GenerationModel, generation_id)
        return to_entity(model) if model else None

    async def latest_for_room(self, room_id: UUID) -> Generation | None:
        model = await self._session.scalar(
            select(GenerationModel)
            .where(GenerationModel.room_id == room_id)
            .order_by(GenerationModel.created_at.desc(), GenerationModel.id.desc())
            .limit(1)
        )
        return to_entity(model) if model else None

    async def add(self, generation: Generation) -> None:
        self._session.add(to_model(generation))
        await self._session.flush()

    async def save(self, generation: Generation) -> None:
        model = await self._session.get(GenerationModel, generation.id)
        if model is None:
            raise GenerationNotFound(generation.id)
        apply_to_model(generation, model)
        await self._session.flush()
        await self._session.refresh(model)
        generation.updated_at = model.updated_at


class FreshSessionGenerationReader:
    """Reads each snapshot in its own short session so long-lived streams hold no connection."""

    def __init__(self, session_factory: async_sessionmaker[AsyncSession]) -> None:
        self._session_factory = session_factory

    async def get(self, generation_id: UUID) -> Generation | None:
        async with self._session_factory() as session:
            model = await session.scalar(
                select(GenerationModel).where(GenerationModel.id == generation_id)
            )
            return to_entity(model) if model else None
