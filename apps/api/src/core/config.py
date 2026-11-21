from functools import lru_cache
from pathlib import Path
from typing import Annotated

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

REPO_ROOT_ENV = Path(__file__).resolve().parents[4] / ".env"

# Free-tier Gemini models that accept image and text input, best first (checked 2026-11).
FREE_GEMINI_MODELS = (
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-3-flash-preview",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash-lite",
)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(REPO_ROOT_ENV, ".env"),
        env_file_encoding="utf-8",
        env_ignore_empty=True,
        extra="ignore",
    )

    app_name: str = "Security Camera Simulator API"
    log_level: str = "INFO"
    cors_origins: list[str] = ["http://localhost:3000"]

    database_url: str = "postgresql+asyncpg://sim:sim@localhost:5432/sim"
    redis_url: str = "redis://localhost:6379/0"

    s3_endpoint_url: str | None = "http://localhost:9000"
    s3_public_endpoint_url: str | None = None
    s3_access_key: str = "sim"
    s3_secret_key: SecretStr = SecretStr("simsimsim")
    s3_region: str = "us-east-1"
    s3_bucket: str = "sim"

    gemini_api_key: SecretStr | None = None
    gemini_models: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: list(FREE_GEMINI_MODELS), min_length=1
    )
    gemini_timeout_seconds: float = Field(default=120, gt=0)
    gemini_enforce_schema: bool = True

    ollama_url: str = "http://localhost:11434"
    ollama_model: str = "qwen3-vl:8b"
    labeler_timeout_seconds: float = Field(default=120, gt=0)
    labeler_confidence_threshold: float = Field(default=0.4, ge=0, le=1)
    sam3_openvino_model_dir: str | None = None
    object_merge_threshold: float = Field(default=0.15, gt=0, le=1)
    object_voxel_size: float = Field(default=0.2, gt=0)
    object_min_points: int = Field(default=20, ge=4)

    recon_timeout_seconds: float = Field(default=240, gt=0)
    recon_cpu_resolution: int = Field(default=224, ge=112)
    recon_max_points: int = Field(default=60000, ge=1000)
    recon_plane_tolerance: float = Field(default=0.06, gt=0)
    recon_ransac_iterations: int = Field(default=120, ge=10)
    recon_plane_min_points: int = Field(default=150, ge=3)
    recon_gap_step: float = Field(default=0.15, gt=0)
    recon_scale_accept: float = Field(default=0.10, gt=0, lt=1)
    recon_scale_reject: float = Field(default=0.25, gt=0, lt=1)

    max_video_bytes: int = Field(default=150 * 1024 * 1024, ge=1)
    video_max_seconds: float = Field(default=90, gt=0)
    video_sample_fps: float = Field(default=2, gt=0)
    video_max_samples: int = Field(default=60, ge=8)
    video_blur_threshold: float = Field(default=100, ge=0)
    video_frame_count: int = Field(default=12, ge=8)
    video_timeout_seconds: float = Field(default=180, gt=0)

    max_images_per_generation: int = Field(default=8, ge=1)
    max_image_bytes: int = Field(default=10 * 1024 * 1024, ge=1)
    presigned_url_ttl_seconds: int = Field(default=3600, ge=60)

    @model_validator(mode="after")
    def scale_thresholds_are_ordered(self) -> "Settings":
        if self.recon_scale_accept >= self.recon_scale_reject:
            raise ValueError("RECON_SCALE_ACCEPT must be below RECON_SCALE_REJECT")
        return self

    @field_validator("gemini_api_key", mode="before")
    @classmethod
    def blank_key_is_missing(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("gemini_models", mode="before")
    @classmethod
    def split_model_list(cls, value: object) -> object:
        if isinstance(value, str):
            return [model.strip() for model in value.split(",") if model.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
