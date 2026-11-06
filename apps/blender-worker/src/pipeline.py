import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from uuid import UUID

from core.database import SqlAlchemyUnitOfWork
from modules.generation.application.pipeline import (
    UNEXPECTED_FAILURE,
    BuildGeneration,
    FailGeneration,
    InterpretGeneration,
)
from modules.generation.application.tracking import GenerationTracker
from modules.generation.domain.ports import AiProvider, ObjectStorage, RoomBuilder
from modules.generation.infrastructure.repository import SqlAlchemyGenerationRepository
from modules.generation.infrastructure.room_gateway import FacadeRoomGateway
from shared.events import EventPublisher
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

logger = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class _JobContext:
    rooms: FacadeRoomGateway
    tracker: GenerationTracker


@dataclass(frozen=True, slots=True)
class GenerationPipeline:
    """Composes the generation use cases for one job, each step in its own session."""

    session_factory: async_sessionmaker[AsyncSession]
    ai: AiProvider
    builder: RoomBuilder
    storage: ObjectStorage
    events: EventPublisher

    async def interpret(self, generation_id: UUID) -> None:
        if await self._guarded(generation_id, self._interpret, fallback=False):
            await self.build(generation_id)

    async def build(self, generation_id: UUID) -> None:
        await self._guarded(generation_id, self._build, fallback=None)

    async def _interpret(self, generation_id: UUID, context: _JobContext) -> bool:
        use_case = InterpretGeneration(self.ai, context.rooms, self.storage, context.tracker)
        return await use_case.execute(generation_id)

    async def _build(self, generation_id: UUID, context: _JobContext) -> None:
        use_case = BuildGeneration(self.builder, context.rooms, self.storage, context.tracker)
        await use_case.execute(generation_id)

    async def _guarded[T](
        self,
        generation_id: UUID,
        step: Callable[[UUID, _JobContext], Awaitable[T]],
        fallback: T,
    ) -> T:
        try:
            async with self.session_factory() as session:
                return await step(generation_id, self._context(session))
        except Exception:
            logger.exception("Generation %s failed unexpectedly", generation_id)
            await self._fail(generation_id)
            return fallback

    async def _fail(self, generation_id: UUID) -> None:
        try:
            async with self.session_factory() as session:
                context = self._context(session)
                await FailGeneration(context.rooms, context.tracker).execute(
                    generation_id, UNEXPECTED_FAILURE
                )
        except Exception:
            logger.exception("Could not mark generation %s as failed", generation_id)

    def _context(self, session: AsyncSession) -> _JobContext:
        return _JobContext(
            rooms=FacadeRoomGateway(session),
            tracker=GenerationTracker(
                generations=SqlAlchemyGenerationRepository(session),
                uow=SqlAlchemyUnitOfWork(session),
                events=self.events,
            ),
        )
