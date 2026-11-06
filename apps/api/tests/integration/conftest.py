"""Integration tests run against a real Postgres.

Set TEST_DATABASE_URL (postgresql+asyncpg://...) to use an existing database, otherwise a
throwaway container is started with testcontainers. Without either, the tests are skipped.
"""

import asyncio
import os
from collections.abc import AsyncIterator, Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from core import config, database
from tests.fakes import FakeEventBus, FakeQueue, FakeStorage

API_ROOT = Path(__file__).resolve().parents[2]
TABLES = "installations, generations, catalog_items, rooms, projects"

pytestmark = pytest.mark.integration


def _start_container() -> Iterator[str]:
    try:
        from testcontainers.postgres import PostgresContainer

        container = PostgresContainer("postgres:16", driver="asyncpg")
        container.start()
    except Exception as error:
        pytest.skip(f"No TEST_DATABASE_URL and Docker is unavailable: {error}")
    try:
        yield container.get_connection_url()
    finally:
        container.stop()


@pytest.fixture(scope="session")
def database_url() -> Iterator[str]:
    if url := os.environ.get("TEST_DATABASE_URL"):
        yield url
        return
    yield from _start_container()


@pytest.fixture(scope="session")
async def migrated(database_url: str) -> AsyncIterator[None]:
    os.environ["DATABASE_URL"] = database_url
    config.get_settings.cache_clear()
    database.get_engine.cache_clear()
    database.get_session_factory.cache_clear()

    alembic_config = Config(str(API_ROOT / "alembic.ini"))
    alembic_config.set_main_option("sqlalchemy.url", database_url)
    await asyncio.to_thread(command.downgrade, alembic_config, "base")
    await asyncio.to_thread(command.upgrade, alembic_config, "head")
    yield
    await database.get_engine().dispose()


@pytest.fixture(autouse=True)
async def clean_tables(migrated: None) -> None:
    async with database.get_engine().begin() as connection:
        await connection.execute(text(f"TRUNCATE {TABLES} CASCADE"))


class Services:
    def __init__(self) -> None:
        self.storage = FakeStorage()
        self.queue = FakeQueue()
        self.events = FakeEventBus()


@pytest.fixture
def services() -> Services:
    return Services()


@pytest.fixture
async def client(migrated: None, services: Services) -> AsyncIterator[AsyncClient]:
    from main import create_app

    app = create_app(with_lifespan=False)
    app.state.storage = services.storage
    app.state.job_queue = services.queue
    app.state.event_bus = services.events
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test/api/v1") as http:
        yield http
