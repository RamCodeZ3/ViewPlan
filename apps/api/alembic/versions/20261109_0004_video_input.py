"""Video inputs and reconstruction metadata."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for name in ("video_key", "profile", "method", "fallback_reason"):
        op.add_column("generations", sa.Column(name, sa.Text(), nullable=True))
    op.add_column(
        "generations",
        sa.Column("frame_keys", postgresql.ARRAY(sa.Text()), nullable=False, server_default="{}"),
    )
    op.add_column("generations", sa.Column("quality", postgresql.JSONB(), nullable=True))


def downgrade() -> None:
    for name in ("video_key", "frame_keys", "profile", "method", "fallback_reason", "quality"):
        op.drop_column("generations", name)
