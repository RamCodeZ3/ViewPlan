from functools import lru_cache

from core.config import Settings
from pydantic import Field


class WorkerSettings(Settings):
    blender_bin: str | None = Field(
        default=None, description="Executable, command or release folder; unset uses the PATH"
    )
    blender_timeout_seconds: float = Field(default=180, gt=0)
    blender_memory_limit_mb: int = Field(default=4096, ge=0, description="0 disables the limit")
    blender_draco: bool = True
    job_timeout_seconds: int = Field(default=600, gt=0)


@lru_cache
def get_worker_settings() -> WorkerSettings:
    return WorkerSettings()
