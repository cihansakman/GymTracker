"""profile and measurements

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-22 18:14:31.834181
"""

import sqlalchemy as sa
import sqlmodel

from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "body_measurements",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("date", sa.Date(), nullable=False),
        sa.Column("weight_kg", sa.Numeric(precision=5, scale=2), nullable=True),
        sa.Column("body_fat_pct", sa.Numeric(precision=3, scale=1), nullable=True),
        sa.Column("chest_cm", sa.Numeric(precision=4, scale=1), nullable=True),
        sa.Column("waist_cm", sa.Numeric(precision=4, scale=1), nullable=True),
        sa.Column("hips_cm", sa.Numeric(precision=4, scale=1), nullable=True),
        sa.Column("shoulders_cm", sa.Numeric(precision=4, scale=1), nullable=True),
        sa.Column("arms_cm", sa.Numeric(precision=4, scale=1), nullable=True),
        sa.Column("thighs_cm", sa.Numeric(precision=4, scale=1), nullable=True),
        sa.Column("notes", sqlmodel.sql.sqltypes.AutoString(length=500), nullable=True),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "date", name="uq_body_measurements_day"),
    )
    op.add_column(
        "users", sa.Column("token_version", sa.Integer(), server_default="0", nullable=False)
    )
    op.add_column("users", sa.Column("height_cm", sa.Numeric(precision=4, scale=1), nullable=True))
    op.add_column(
        "users", sa.Column("phase", sqlmodel.sql.sqltypes.AutoString(length=20), nullable=True)
    )
    op.add_column("users", sa.Column("phase_started_on", sa.Date(), nullable=True))
    op.add_column(
        "users", sa.Column("target_weight_kg", sa.Numeric(precision=5, scale=2), nullable=True)
    )
    op.add_column(
        "users", sa.Column("weekly_goal", sa.Integer(), server_default="3", nullable=False)
    )
    # This mood no longer exists.
    op.execute("UPDATE workout_sessions SET mood = NULL WHERE mood = 'grumpy'")


def downgrade() -> None:
    op.drop_column("users", "weekly_goal")
    op.drop_column("users", "target_weight_kg")
    op.drop_column("users", "phase_started_on")
    op.drop_column("users", "phase")
    op.drop_column("users", "height_cm")
    op.drop_column("users", "token_version")
    op.drop_table("body_measurements")
