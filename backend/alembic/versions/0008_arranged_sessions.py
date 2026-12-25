"""remember that the exercises of a session were put in order by hand

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-25 12:00:00
"""

import sqlalchemy as sa

from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "workout_sessions",
        sa.Column("arranged", sa.Boolean(), server_default=sa.false(), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("workout_sessions", "arranged")
