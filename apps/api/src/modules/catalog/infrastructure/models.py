from typing import Any

from sqlalchemy import Index, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from core.database import TimestampedModel


class CatalogItemModel(TimestampedModel):
    __tablename__ = "catalog_items"
    __table_args__ = (Index("ix_catalog_items_type_created", "type", "created_at"),)

    slug: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    type: Mapped[str] = mapped_column(String(32), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    model_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    specs: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
