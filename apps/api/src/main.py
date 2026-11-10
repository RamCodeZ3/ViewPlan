from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from core.config import get_settings
from core.database import get_engine
from core.errors import ErrorBody, register_error_handlers
from core.logging import configure_logging
from infrastructure.queue.arq_queue import ArqJobQueue
from infrastructure.queue.redis_events import RedisEventBus
from infrastructure.storage.s3 import S3ObjectStorage
from modules.analysis.api.router import router as analysis_router
from modules.catalog.api.router import router as catalog_router
from modules.generation.api.assistant import assistant_router
from modules.generation.api.router import room_generations_router
from modules.generation.api.router import router as generations_router
from modules.installations.api.router import router as installations_router
from modules.projects.api.router import router as projects_router
from modules.rooms.api.router import project_rooms_router
from modules.rooms.api.router import router as rooms_router
from shared.schemas import ApiModel


class HealthResponse(ApiModel):
    status: str
    worker_profiles: list[str]


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    app.state.storage = S3ObjectStorage(settings)
    await app.state.storage.ensure_bucket()
    app.state.job_queue = await ArqJobQueue.connect(settings.redis_url)
    app.state.event_bus = RedisEventBus.from_url(settings.redis_url)
    try:
        yield
    finally:
        await app.state.event_bus.close()
        await app.state.job_queue.close()
        await get_engine().dispose()


def build_api_router() -> APIRouter:
    api = APIRouter(prefix="/api/v1", responses={"default": {"model": ErrorBody}})
    for router in (
        projects_router,
        project_rooms_router,
        rooms_router,
        room_generations_router,
        assistant_router,
        generations_router,
        catalog_router,
        installations_router,
        analysis_router,
    ):
        api.include_router(router)

    @api.get("/health", tags=["health"])
    async def health(request: Request) -> HealthResponse:
        queue = getattr(request.app.state, "job_queue", None)
        profiles = await queue.active_profiles() if queue else []
        return HealthResponse(status="ok", worker_profiles=profiles)

    return api


def create_app(*, with_lifespan: bool = True) -> FastAPI:
    settings = get_settings()
    configure_logging(settings.log_level)
    app = FastAPI(
        title=settings.app_name, version="0.1.0", lifespan=lifespan if with_lifespan else None
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    register_error_handlers(app)
    app.include_router(build_api_router())
    return app


app = create_app()
