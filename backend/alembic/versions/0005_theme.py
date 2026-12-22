"""colour theme per user

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-22 21:10:00
"""

import sqlalchemy as sa
import sqlmodel

from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "theme",
            sqlmodel.sql.sqltypes.AutoString(length=20),
            server_default="crimson",
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_column("users", "theme")
