from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, String, Text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from core.database import TimestampedModel


class GenerationModel(TimestampedModel):
    __tablename__ = "generations"
    __table_args__ = (Index("ix_generations_room_created", "room_id", "created_at"),)

    room_id: Mapped[UUID] = mapped_column(
        ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    kind: Mapped[str] = mapped_column(Text, nullable=False, server_default="initial")
    intent: Mapped[str | None] = mapped_column(Text, nullable=True)
    prompt: Mapped[str] = mapped_column(Text, nullable=False, default="")
    image_keys: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, default=list)
    reference: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    review_required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    video_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    frame_keys: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False, default=list)
    profile: Mapped[str | None] = mapped_column(Text, nullable=True)
    method: Mapped[str | None] = mapped_column(Text, nullable=True)
    fallback_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    quality: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
