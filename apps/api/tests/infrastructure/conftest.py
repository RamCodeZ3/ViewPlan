"""Adapter tests against real Redis and MinIO started with testcontainers (needs Docker)."""

from collections.abc import Callable, Iterator
from typing import Any

import pytest

pytestmark = pytest.mark.integration


def _start(make: Callable[[], Any]) -> Any:
    try:
        container = make()
        container.start()
    except Exception as error:
        pytest.skip(f"Docker is unavailable: {error}")
    return container


@pytest.fixture(scope="session")
def redis_url() -> Iterator[str]:
    from testcontainers.redis import RedisContainer

    container = _start(lambda: RedisContainer("redis:7"))
    try:
        host = container.get_container_host_ip()
        yield f"redis://{host}:{container.get_exposed_port(6379)}/0"
    finally:
        container.stop()


@pytest.fixture(scope="session")
def minio_endpoint() -> Iterator[str]:
    from testcontainers.minio import MinioContainer

    container = _start(lambda: MinioContainer(access_key="sim", secret_key="simsimsim"))
    try:
        host = container.get_container_host_ip()
        yield f"http://{host}:{container.get_exposed_port(9000)}"
    finally:
        container.stop()
