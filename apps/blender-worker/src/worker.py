import logging
from typing import Any, ClassVar
from uuid import UUID

import core.models_registry  # noqa: F401  # registers every model so cross-module foreign keys resolve
from arq.connections import RedisSettings
from core.database import get_engine, get_session_factory
from core.logging import configure_logging
from infrastructure.ai.factory import build_ai_provider
from infrastructure.queue.arq_queue import redis_settings
from infrastructure.queue.redis_events import RedisEventBus
from infrastructure.storage.s3 import S3ObjectStorage

from config import get_worker_settings
from pipeline import GenerationPipeline
from runner import BlenderRoomBuilder, resolve_blender

logger = logging.getLogger(__name__)

Context = dict[str, Any]


async def startup(ctx: Context) -> None:
    settings = get_worker_settings()
    configure_logging(settings.log_level)
    storage = S3ObjectStorage(settings)
    await storage.ensure_bucket()
    events = RedisEventBus.from_url(settings.redis_url)
    blender = resolve_blender(settings.blender_bin)
    if blender is None:
        logger.warning("Blender was not found (BLENDER_BIN or PATH): build jobs will fail")
    else:
        logger.info("Using Blender at %s", blender)
    ctx["events"] = events
    ctx["pipeline"] = GenerationPipeline(
        session_factory=get_session_factory(),
        ai=build_ai_provider(settings),
        builder=BlenderRoomBuilder(
            blender_bin=blender or settings.blender_bin or "blender",
            timeout=settings.blender_timeout_seconds,
            memory_limit_mb=settings.blender_memory_limit_mb,
            draco=settings.blender_draco,
        ),
        storage=storage,
        events=events,
    )
    if settings.gemini_api_key is None:
        logger.warning("GEMINI_API_KEY is not set: image interpretation jobs will fail")


async def shutdown(ctx: Context) -> None:
    await ctx["events"].close()
    await get_engine().dispose()


async def interpret_generation(ctx: Context, generation_id: str) -> None:
    pipeline: GenerationPipeline = ctx["pipeline"]
    await pipeline.interpret(UUID(generation_id))


async def build_generation(ctx: Context, generation_id: str) -> None:
    pipeline: GenerationPipeline = ctx["pipeline"]
    await pipeline.build(UUID(generation_id))


class WorkerSettings:
    functions: ClassVar[list[Any]] = [interpret_generation, build_generation]
    on_startup = startup
    on_shutdown = shutdown
    redis_settings: ClassVar[RedisSettings] = redis_settings(get_worker_settings().redis_url)
    max_jobs = 1
    job_timeout = get_worker_settings().job_timeout_seconds
    max_tries = 3
