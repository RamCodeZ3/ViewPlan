from uuid import UUID

from arq import ArqRedis, create_pool
from arq.connections import RedisSettings

from .worker_registry import WorkerRegistry

INTERPRET_JOB = "frames_generation"


def redis_settings(url: str) -> RedisSettings:
    return RedisSettings.from_dsn(url)


class ArqJobQueue:
    def __init__(self, pool: ArqRedis) -> None:
        self._pool = pool

    @classmethod
    async def connect(cls, url: str) -> "ArqJobQueue":
        return cls(await create_pool(redis_settings(url)))

    async def enqueue_interpretation(self, generation_id: UUID) -> None:
        await self._pool.enqueue_job(INTERPRET_JOB, str(generation_id), _queue_name="frames")

    async def active_profiles(self) -> list[str]:
        return await WorkerRegistry(self._pool).active_profiles()

    async def close(self) -> None:
        await self._pool.aclose()
