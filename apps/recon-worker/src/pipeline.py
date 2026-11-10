import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from uuid import UUID

from core.database import SqlAlchemyUnitOfWork
from modules.generation.application.pipeline import (
    UNEXPECTED_FAILURE,
    FailGeneration,
    InterpretGeneration,
)
from modules.generation.application.tracking import GenerationTracker
from modules.generation.application.use_cases import load_generation
from modules.generation.domain.entities import GenerationStatus
from modules.generation.domain.ports import AiProvider, ObjectStorage
from modules.generation.domain.storage_keys import frame_key
from modules.generation.infrastructure.repository import SqlAlchemyGenerationRepository
from modules.generation.infrastructure.room_gateway import FacadeRoomGateway
from shared.events import EventPublisher
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from config import WorkerSettings
from frames import FrameExtractionFailed, extract_frames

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
    storage: ObjectStorage
    events: EventPublisher

    async def frames(self, generation_id: UUID, settings: WorkerSettings) -> None:
        async def prepare(generation_id: UUID, context: _JobContext) -> bool:
            generation = await load_generation(context.tracker.generations, generation_id)
            if generation.status not in {
                GenerationStatus.QUEUED,
                GenerationStatus.EXTRACTING,
                GenerationStatus.INTERPRETING,
            }:
                return False
            if generation.video_key and not generation.frame_keys:
                generation.status = GenerationStatus.EXTRACTING
                await context.tracker.record(generation)
                try:
                    frames = await extract_frames(
                        await self.storage.get(generation.video_key), settings
                    )
                except FrameExtractionFailed as error:
                    await FailGeneration(context.rooms, context.tracker).execute(
                        generation_id, str(error)
                    )
                    return False
                keys = []
                for index, frame in enumerate(frames):
                    key = frame_key(generation_id, index)
                    await self.storage.put(key, frame, "image/jpeg")
                    keys.append(key)
                generation.frame_keys = keys
                await context.tracker.record(generation)
            return True

        if await self._guarded(generation_id, prepare, fallback=False):
            await self.interpret(generation_id)

    async def interpret(self, generation_id: UUID) -> None:
        await self._guarded(generation_id, self._interpret, fallback=False)

    async def _interpret(self, generation_id: UUID, context: _JobContext) -> bool:
        use_case = InterpretGeneration(self.ai, context.rooms, self.storage, context.tracker)
        return await use_case.execute(generation_id)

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
