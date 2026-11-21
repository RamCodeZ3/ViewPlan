import asyncio
import json
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from redis.asyncio import Redis
from redis.asyncio.client import PubSub
from redis.exceptions import RedisError

from shared.events import EventPayload

logger = logging.getLogger(__name__)

POLL_INTERVAL_SECONDS = 15.0


class RedisSubscription:
    def __init__(self, pubsub: PubSub, poll_interval: float) -> None:
        self._pubsub = pubsub
        self._poll_interval = poll_interval

    async def next_event(self) -> EventPayload | None:
        loop = asyncio.get_running_loop()
        deadline = loop.time() + self._poll_interval
        # Skipped subscribe confirmations also return None, so keep waiting until the deadline.
        while (remaining := deadline - loop.time()) > 0:
            message = await self._pubsub.get_message(
                ignore_subscribe_messages=True, timeout=remaining
            )
            if message is not None:
                data = json.loads(message["data"])
                return data if isinstance(data, dict) else None
        return None


class RedisEventBus:
    def __init__(self, redis: Redis, poll_interval: float = POLL_INTERVAL_SECONDS) -> None:
        self._redis = redis
        self._poll_interval = poll_interval

    @classmethod
    def from_url(cls, url: str) -> "RedisEventBus":
        return cls(Redis.from_url(url))

    async def publish(self, channel: str, payload: EventPayload) -> None:
        # Events are best effort: the database is the source of truth and watchers re-poll it.
        try:
            await self._redis.publish(channel, json.dumps(payload))
        except RedisError:
            logger.warning("Could not publish event on %s", channel, exc_info=True)

    @asynccontextmanager
    async def subscribe(self, channel: str) -> AsyncIterator[RedisSubscription]:
        async with self._redis.pubsub() as pubsub:
            await pubsub.subscribe(channel)
            yield RedisSubscription(pubsub, self._poll_interval)

    async def close(self) -> None:
        await self._redis.aclose()
