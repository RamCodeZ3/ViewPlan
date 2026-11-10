from functools import lru_cache
from typing import Literal

from core.config import Settings
from pydantic import Field


class WorkerSettings(Settings):
    recon_profile: Literal["auto", "none", "cpu", "cuda"] = "auto"
    recon_min_ram_gb: float = Field(default=16, gt=0)
    recon_min_cores: int = Field(default=1, ge=1)
    recon_frames_none: int = Field(default=12, ge=8)
    recon_frames_cpu: int = Field(default=10, ge=8)
    recon_frames_cuda: int = Field(default=24, ge=8)
    recon_heartbeat_ttl_seconds: int = Field(default=60, ge=6)
    job_timeout_seconds: int = Field(default=600, gt=0)


@lru_cache
def get_worker_settings() -> WorkerSettings:
    return WorkerSettings()
