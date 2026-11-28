"""add repositories.share_token_hash and shared_at

Revision ID: e4f5a6b7c8d9
Revises: d9e0f1a2b3c4
Create Date: 2026-11-29 00:00:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "e4f5a6b7c8d9"
down_revision: Union[str, Sequence[str], None] = "d9e0f1a2b3c4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

INDEX = "ix_repositories_share_token_hash"


def upgrade() -> None:
    """Add the columns that hold a repository's read-only share link.

    ``share_token_hash`` is the SHA-256 digest of the link's token and ``NULL``
    while sharing is off; the unique index makes a token resolve to at most one
    repository (Postgres allows any number of ``NULL`` rows in a unique index).
    Safe to run twice: each step checks what is already there.
    """
    bind = op.get_bind()
    existing = {column["name"] for column in sa.inspect(bind).get_columns("repositories")}
    if "share_token_hash" not in existing:
        op.add_column("repositories", sa.Column("share_token_hash", sa.String(64), nullable=True))
    if "shared_at" not in existing:
        op.add_column(
            "repositories", sa.Column("shared_at", sa.DateTime(timezone=True), nullable=True)
        )
    op.execute(f"CREATE UNIQUE INDEX IF NOT EXISTS {INDEX} ON repositories (share_token_hash)")


def downgrade() -> None:
    """Drop the index and both columns, which disables every share link."""
    op.execute(f"DROP INDEX IF EXISTS {INDEX}")
    op.drop_column("repositories", "shared_at")
    op.drop_column("repositories", "share_token_hash")
