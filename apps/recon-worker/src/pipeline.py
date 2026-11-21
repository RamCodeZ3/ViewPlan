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
from modules.generation.domain.entities import GenerationKind, GenerationStatus
from modules.generation.domain.ports import (
    AiProvider,
    ObjectStorage,
    ReconstructionQueue,
    SceneReconstructor,
)
from modules.generation.domain.storage_keys import frame_key
from modules.generation.infrastructure.repository import SqlAlchemyGenerationRepository
from modules.generation.infrastructure.room_gateway import FacadeRoomGateway
from shared.events import EventPublisher
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from config import WorkerSettings
from frames import FrameExtractionFailed, extract_frames
from labeling import Labelers
from metric import ReconstructGeneration
from profile import frame_count
from routing import route_generation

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
    queue: ReconstructionQueue | None = None

    reconstructor: SceneReconstructor | None = None
    settings: WorkerSettings | None = None
    labelers: Labelers | None = None

    async def frames(self, generation_id: UUID, settings: WorkerSettings) -> None:
        decision = await route_generation(self.queue)
        extraction_settings = settings.model_copy(
            update={"video_frame_count": frame_count(decision.profile, settings)}
        )

        async def prepare(generation_id: UUID, context: _JobContext) -> str | None:
            generation = await load_generation(context.tracker.generations, generation_id)
            if generation.status not in {
                GenerationStatus.QUEUED,
                GenerationStatus.EXTRACTING,
                GenerationStatus.RECONSTRUCTING,
                GenerationStatus.INTERPRETING,
            }:
                return None
            if generation.kind is GenerationKind.REVISION:
                generation.profile = "none"
                generation.method = "ai_estimate"
                await context.tracker.record(generation)
                return "none"
            if generation.status is GenerationStatus.INTERPRETING:
                return "none"
            if generation.video_key and not generation.frame_keys:
                generation.begin_extraction()
                await context.tracker.record(generation)
                try:
                    frames = await extract_frames(
                        await self.storage.get(generation.video_key), extraction_settings
                    )
                except FrameExtractionFailed as error:
                    await FailGeneration(context.rooms, context.tracker).execute(
                        generation_id, str(error)
                    )
                    return None
                keys = []
                for index, frame in enumerate(frames):
                    key = frame_key(generation_id, index)
                    await self.storage.put(key, frame, "image/jpeg")
                    keys.append(key)
                generation.frame_keys = keys
            destination = await route_generation(self.queue)
            generation.profile = destination.profile
            generation.fallback_reason = destination.fallback_reason
            if destination.profile != "none":
                generation.begin_reconstruction()
            else:
                generation.method = "ai_estimate"
            await context.tracker.record(generation)
            return destination.profile

        target = await self._guarded(generation_id, prepare, fallback=None)
        if target is None:
            return
        if target != "none" and self.queue:
            await self.queue.enqueue_reconstruction(generation_id, target)
        else:
            await self.interpret(generation_id)

    async def reconstruct(self, generation_id: UUID) -> None:
        async def reconstruct(generation_id: UUID, context: _JobContext) -> bool:
            generation = await load_generation(context.tracker.generations, generation_id)
            if generation.status is GenerationStatus.INTERPRETING:
                return True
            if generation.status not in {
                GenerationStatus.RECONSTRUCTING,
                GenerationStatus.LABELING,
            }:
                return False
            return await ReconstructGeneration(
                self.reconstructor,
                self.storage,
                context.rooms,
                context.tracker,
                self.settings or WorkerSettings(),
                self.labelers,
            ).execute(generation)

        if await self._guarded(generation_id, reconstruct, fallback=False):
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
