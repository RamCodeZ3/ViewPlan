from contextlib import AbstractAsyncContextManager
from typing import Any, Protocol

EventPayload = dict[str, Any]


class EventPublisher(Protocol):
    async def publish(self, channel: str, payload: EventPayload) -> None: ...


class Subscription(Protocol):
    async def next_event(self) -> EventPayload | None:
        """Return the next event, or None when nothing arrived within the poll interval."""
        ...


class EventSubscriber(Protocol):
    def subscribe(self, channel: str) -> AbstractAsyncContextManager[Subscription]: ...
