from functools import lru_cache

from core.config import Settings
from pydantic import Field


class WorkerSettings(Settings):
    job_timeout_seconds: int = Field(default=600, gt=0)


@lru_cache
def get_worker_settings() -> WorkerSettings:
    return WorkerSettings()
