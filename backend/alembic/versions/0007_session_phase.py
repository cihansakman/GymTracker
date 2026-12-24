"""training phase per session, so that a later change of phase keeps past paws

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-24 19:00:00
"""

import sqlalchemy as sa
import sqlmodel

from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "workout_sessions",
        sa.Column("phase", sqlmodel.sql.sqltypes.AutoString(length=20), nullable=True),
    )
    # Only the current phase is known, so earlier sessions stay without one.
    op.execute(
        """
        UPDATE workout_sessions SET phase = users.phase FROM users
        WHERE users.id = workout_sessions.user_id
          AND workout_sessions.date >= users.phase_started_on
        """
    )


def downgrade() -> None:
    op.drop_column("workout_sessions", "phase")
