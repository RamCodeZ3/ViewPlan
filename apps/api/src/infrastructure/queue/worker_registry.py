from redis.asyncio import Redis
from redis.exceptions import RedisError

HEARTBEAT_PREFIX = "recon:workers:"
CAPABLE_PROFILES = frozenset({"cpu", "cuda"})


class WorkerRegistry:
    def __init__(self, redis: Redis) -> None:
        self.redis = redis

    async def announce(self, worker_id: str, profile: str, ttl_seconds: int) -> None:
        await self.redis.set(f"{HEARTBEAT_PREFIX}{worker_id}", profile, ex=ttl_seconds)

    async def remove(self, worker_id: str) -> None:
        await self.redis.delete(f"{HEARTBEAT_PREFIX}{worker_id}")

    async def active_profiles(self) -> list[str]:
        try:
            keys = [key async for key in self.redis.scan_iter(match=f"{HEARTBEAT_PREFIX}*")]
            if not keys:
                return []
            values = await self.redis.mget(keys)
        except RedisError:
            return []
        profiles = {value.decode() if isinstance(value, bytes) else value for value in values}
        return sorted(profile for profile in profiles if profile in CAPABLE_PROFILES)
