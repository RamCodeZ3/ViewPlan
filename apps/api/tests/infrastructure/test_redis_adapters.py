from uuid import uuid4

from arq import create_pool

from infrastructure.queue.arq_queue import INTERPRET_JOB, ArqJobQueue, redis_settings
from infrastructure.queue.redis_events import RedisEventBus


async def test_events_round_trip(redis_url: str) -> None:
    from redis.asyncio import Redis

    bus = RedisEventBus(Redis.from_url(redis_url), poll_interval=1)
    try:
        async with bus.subscribe("generations:x") as subscription:
            await bus.publish("generations:x", {"status": "building"})
            assert await subscription.next_event() == {"status": "building"}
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
