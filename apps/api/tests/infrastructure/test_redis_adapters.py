from uuid import uuid4

from arq import create_pool

from infrastructure.queue.arq_queue import INTERPRET_JOB, ArqJobQueue, redis_settings
from infrastructure.queue.redis_events import RedisEventBus


async def test_events_round_trip(redis_url: str) -> None:
    from redis.asyncio import Redis

    bus = RedisEventBus(Redis.from_url(redis_url), poll_interval=1)
    try:
        async with bus.subscribe("generations:x") as subscription:
            await bus.publish("generations:x", {"status": "reconstructing"})
            assert await subscription.next_event() == {"status": "reconstructing"}
            assert await subscription.next_event() is None
    finally:
        await bus.close()


async def test_jobs_are_enqueued(redis_url: str) -> None:
    queue = await ArqJobQueue.connect(redis_url)
    generation_id = uuid4()
    try:
        await queue.enqueue_interpretation(generation_id)
    finally:
        await queue.close()

    pool = await create_pool(redis_settings(redis_url))
    try:
        jobs = await pool.queued_jobs(queue_name="frames")
    finally:
        await pool.aclose()
    assert [(job.function, job.args) for job in jobs] == [(INTERPRET_JOB, (str(generation_id),))]


async def test_worker_heartbeats_expire(redis_url: str) -> None:
    import asyncio

    from redis.asyncio import Redis

    from infrastructure.queue.worker_registry import HEARTBEAT_PREFIX, WorkerRegistry

    redis = Redis.from_url(redis_url)
    registry = WorkerRegistry(redis)
    try:
        await registry.announce("cpu-worker", "cpu", 60)
        await registry.announce("cuda-worker", "cuda", 60)
        assert await registry.active_profiles() == ["cpu", "cuda"]
        assert 0 < await redis.ttl(f"{HEARTBEAT_PREFIX}cpu-worker") <= 60
        await redis.pexpire(f"{HEARTBEAT_PREFIX}cuda-worker", 1)
        await asyncio.sleep(0.02)
        assert await registry.active_profiles() == ["cpu"]
        await registry.remove("cpu-worker")
        assert await registry.active_profiles() == []
    finally:
        await redis.aclose()
