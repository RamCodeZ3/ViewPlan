import asyncio
import logging
import signal
from contextlib import suppress
from typing import Any, ClassVar
from uuid import UUID, uuid4

import core.models_registry  # noqa: F401  # registers every model so cross-module foreign keys resolve
from arq.connections import RedisSettings
from arq.worker import create_worker
from core.database import get_engine, get_session_factory
from core.logging import configure_logging
from infrastructure.ai.factory import build_ai_provider
from infrastructure.queue.arq_queue import redis_settings
from infrastructure.queue.redis_events import RedisEventBus
from infrastructure.queue.worker_registry import WorkerRegistry
from infrastructure.reconstruction.mapanything import MapAnythingReconstructor
from infrastructure.storage.s3 import S3ObjectStorage

from config import get_worker_settings
from labeler_factory import build_labelers
from pipeline import GenerationPipeline
from profile import detect_hardware, select_profile
from routing import RedisReconstructionQueue

logger = logging.getLogger(__name__)

Context = dict[str, Any]


async def startup(ctx: Context) -> None:
    settings = get_worker_settings()
    configure_logging(settings.log_level)
    storage = S3ObjectStorage(settings)
    await storage.ensure_bucket()
    events = RedisEventBus.from_url(settings.redis_url)
    ctx["events"] = events
    ctx["pipeline"] = GenerationPipeline(
        session_factory=get_session_factory(),
        ai=build_ai_provider(settings),
        storage=storage,
        events=events,
        queue=RedisReconstructionQueue(ctx["redis"]),
        reconstructor=(
            MapAnythingReconstructor(
                ctx["profile"],
                settings.recon_timeout_seconds,
                settings.recon_cpu_resolution,
            )
            if ctx["profile"] != "none"
            else None
        ),
        settings=settings,
        labelers=build_labelers(settings, ctx["profile"]),
    )
    profile = ctx["profile"]
    logger.info("Reconstruction worker profile=%s queue=%s", profile, ctx["queue_name"])
    if ctx["queue_name"] != "frames":
        registry = WorkerRegistry(ctx["redis"])
        worker_id = str(uuid4())
        ctx["registry"] = registry
        ctx["worker_id"] = worker_id
        await registry.announce(worker_id, profile, settings.recon_heartbeat_ttl_seconds)
        ctx["heartbeat"] = asyncio.create_task(heartbeat(registry, worker_id, profile))
    if settings.gemini_api_key is None:
        logger.warning("GEMINI_API_KEY is not set: image interpretation jobs will fail")


async def heartbeat(registry: WorkerRegistry, worker_id: str, profile: str) -> None:
    settings = get_worker_settings()
    while True:
        await asyncio.sleep(settings.recon_heartbeat_ttl_seconds / 3)
        try:
            await registry.announce(worker_id, profile, settings.recon_heartbeat_ttl_seconds)
        except Exception:
            logger.exception("Could not refresh reconstruction worker heartbeat")


async def shutdown(ctx: Context) -> None:
    if "heartbeat" in ctx:
        ctx["heartbeat"].cancel()
        with suppress(asyncio.CancelledError):
            await ctx["heartbeat"]
        await ctx["registry"].remove(ctx["worker_id"])
    await ctx["events"].close()


async def frames_generation(ctx: Context, generation_id: str) -> None:
    pipeline: GenerationPipeline = ctx["pipeline"]
    await pipeline.frames(UUID(generation_id), get_worker_settings())


async def reconstruct_generation(ctx: Context, generation_id: str) -> None:
    pipeline: GenerationPipeline = ctx["pipeline"]
    await pipeline.reconstruct(UUID(generation_id))


class WorkerSettings:
    functions: ClassVar[list[Any]] = [
        frames_generation,
        reconstruct_generation,
    ]
    on_startup = startup
    on_shutdown = shutdown
    redis_settings: ClassVar[RedisSettings] = redis_settings(get_worker_settings().redis_url)
    queue_name = "frames"
    max_jobs = 1
    job_timeout = get_worker_settings().job_timeout_seconds
    max_tries = 3


async def main() -> None:
    settings = get_worker_settings()
    facts = await asyncio.to_thread(detect_hardware)
    profile = select_profile(facts, settings)
    configure_logging(settings.log_level)
    logger.info("Detected hardware=%s selected profile=%s", facts, profile)
    queues = ["frames"] + ([f"recon:{profile}"] if profile != "none" else [])
    workers = [
        create_worker(
            dict(vars(WorkerSettings)),
            queue_name=queue,
            handle_signals=False,
            ctx={"profile": profile, "queue_name": queue},
        )
        for queue in queues
    ]
    task = asyncio.current_task()
    assert task is not None
    loop = asyncio.get_running_loop()
    for signum in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(signum, task.cancel)
    try:
        await asyncio.gather(*(worker.async_run() for worker in workers))
    finally:
        await asyncio.gather(*(worker.close() for worker in workers))
        await get_engine().dispose()


if __name__ == "__main__":
    with suppress(asyncio.CancelledError):
        asyncio.run(main())
