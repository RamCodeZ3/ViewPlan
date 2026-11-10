from uuid import UUID

from arq import ArqRedis, create_pool
from arq.connections import RedisSettings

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

    async def close(self) -> None:
        await self._pool.aclose()
