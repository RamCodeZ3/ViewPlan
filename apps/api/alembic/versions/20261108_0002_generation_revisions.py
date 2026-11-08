"""Add generation revision metadata."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "generations", sa.Column("kind", sa.Text(), nullable=False, server_default="initial")
    )
    op.add_column("generations", sa.Column("intent", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("generations", "intent")
    op.drop_column("generations", "kind")
