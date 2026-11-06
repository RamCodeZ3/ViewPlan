"""initial schema

Revision ID: 0001
Revises:
Create Date: 2026-11-05
"""

from collections.abc import Sequence
from datetime import datetime

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _timestamps() -> list[sa.Column[datetime]]:
    return [
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    ]


def upgrade() -> None:
    op.create_table(
        "projects",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("owner_id", sa.String(128), nullable=False),
        *_timestamps(),
    )
    op.create_index("ix_projects_owner_created", "projects", ["owner_id", "created_at"])

    op.create_table(
        "rooms",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "project_id",
            sa.Uuid(),
            sa.ForeignKey("projects.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("status", sa.String(32), nullable=False),
        sa.Column("room_spec", postgresql.JSONB(), nullable=True),
        sa.Column("model_key", sa.String(512), nullable=True),
        *_timestamps(),
    )
    op.create_index("ix_rooms_project_created", "rooms", ["project_id", "created_at"])

    op.create_table(
        "generations",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "room_id", sa.Uuid(), sa.ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("status", sa.String(32), nullable=False),
        sa.Column("prompt", sa.Text(), nullable=False),
        sa.Column("image_keys", postgresql.ARRAY(sa.Text()), nullable=False),
        sa.Column("reference", postgresql.JSONB(), nullable=True),
        sa.Column("review_required", sa.Boolean(), nullable=False),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        *_timestamps(),
    )
    op.create_index("ix_generations_room_created", "generations", ["room_id", "created_at"])

    op.create_table(
        "catalog_items",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("slug", sa.String(100), nullable=False, unique=True),
        sa.Column("type", sa.String(32), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("model_key", sa.String(512), nullable=True),
        sa.Column("specs", postgresql.JSONB(), nullable=False),
        *_timestamps(),
    )
    op.create_index("ix_catalog_items_type_created", "catalog_items", ["type", "created_at"])

    op.create_table(
        "installations",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "room_id",
            sa.Uuid(),
            sa.ForeignKey("rooms.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("scene", postgresql.JSONB(), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        *_timestamps(),
    )


def downgrade() -> None:
    op.drop_table("installations")
    op.drop_index("ix_catalog_items_type_created", table_name="catalog_items")
    op.drop_table("catalog_items")
    op.drop_index("ix_generations_room_created", table_name="generations")
    op.drop_table("generations")
    op.drop_index("ix_rooms_project_created", table_name="rooms")
    op.drop_table("rooms")
    op.drop_index("ix_projects_owner_created", table_name="projects")
    op.drop_table("projects")
