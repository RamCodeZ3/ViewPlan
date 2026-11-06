from sqlalchemy import Index, String
from sqlalchemy.orm import Mapped, mapped_column

from core.database import TimestampedModel


class ProjectModel(TimestampedModel):
    __tablename__ = "projects"
    __table_args__ = (Index("ix_projects_owner_created", "owner_id", "created_at"),)

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    owner_id: Mapped[str] = mapped_column(String(128), nullable=False)
