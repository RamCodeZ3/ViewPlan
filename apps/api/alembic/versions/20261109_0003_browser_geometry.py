"""Build rooms in the browser instead of storing generated models."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("""
        UPDATE generations AS g
        SET status = CASE WHEN r.room_spec IS NOT NULL THEN 'completed' ELSE 'failed' END,
            finished_at = now(), updated_at = now(),
            error = CASE WHEN r.room_spec IS NULL THEN 'The room has no spec' ELSE NULL END
        FROM rooms AS r WHERE g.room_id = r.id AND g.status = 'building'
    """)
    op.execute("""
        UPDATE rooms SET status = CASE WHEN room_spec IS NOT NULL THEN 'ready' ELSE 'failed' END,
            updated_at = now()
        WHERE status = 'generating' AND EXISTS (
            SELECT 1 FROM generations g WHERE g.room_id = rooms.id
            AND g.status IN ('completed', 'failed')
        ) AND NOT EXISTS (
            SELECT 1 FROM generations g WHERE g.room_id = rooms.id
            AND g.status IN ('queued', 'interpreting', 'awaiting_review')
        )
    """)
    op.drop_column("rooms", "model_key")


def downgrade() -> None:
    op.add_column("rooms", sa.Column("model_key", sa.String(512), nullable=True))
