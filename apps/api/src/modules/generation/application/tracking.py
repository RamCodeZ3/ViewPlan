from dataclasses import dataclass

from shared.events import EventPublisher
from shared.types import UnitOfWork

from ..domain.entities import Generation
from ..domain.events import generation_channel, generation_event
from ..domain.ports import GenerationRepository


@dataclass(frozen=True, slots=True)
class GenerationTracker:
    """Persists a generation change, commits it and only then announces it."""

    generations: GenerationRepository
    uow: UnitOfWork
    events: EventPublisher

    async def record(self, generation: Generation) -> None:
        await self.generations.save(generation)
        await self.uow.commit()
        await self.events.publish(generation_channel(generation.id), generation_event(generation))
