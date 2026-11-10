from dataclasses import dataclass
from uuid import UUID

from arq import ArqRedis
from infrastructure.queue.worker_registry import WorkerRegistry
from modules.generation.domain.ports import ReconstructionQueue

from profile import Profile


@dataclass(frozen=True, slots=True)
class RouteDecision:
    profile: Profile
    fallback_reason: str | None


def choose_route(profiles: list[str]) -> RouteDecision:
    candidates: tuple[Profile, ...] = ("cuda", "cpu")
    for profile in candidates:
        if profile in profiles:
            return RouteDecision(profile, None)
    return RouteDecision("none", "no_capable_worker")


class RedisReconstructionQueue:
    def __init__(self, pool: ArqRedis) -> None:
        self.pool = pool
        self.registry = WorkerRegistry(pool)

    async def active_profiles(self) -> list[str]:
        return await self.registry.active_profiles()

    async def enqueue_reconstruction(self, generation_id: UUID, profile: str) -> None:
        await self.pool.enqueue_job(
            "reconstruct_generation",
            str(generation_id),
            _queue_name=f"recon:{profile}",
            _job_id=f"reconstruct:{generation_id}",
        )


async def route_generation(queue: ReconstructionQueue | None) -> RouteDecision:
    return choose_route(await queue.active_profiles() if queue else [])
