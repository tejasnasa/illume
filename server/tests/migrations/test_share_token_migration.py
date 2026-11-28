"""The migration that adds ``repositories.share_token_hash`` and ``shared_at``.

Runs on a scratch database for the same reason the agent-runs round trip does.
"""

from __future__ import annotations

import pytest
from sqlalchemy import inspect
from sqlalchemy.exc import IntegrityError

from tests.conftest import _existing_loggers_survive
from tests.migrations.test_agent_runs_migration import scratch_database  # noqa: F401

pytestmark = pytest.mark.migration

REVISION = "e4f5a6b7c8d9"
PARENT = "d9e0f1a2b3c4"
INDEX = "ix_repositories_share_token_hash"


def columns(engine) -> dict[str, dict]:
    return {c["name"]: c for c in inspect(engine).get_columns("repositories")}


def indexes(engine) -> dict[str, dict]:
    return {i["name"]: i for i in inspect(engine).get_indexes("repositories")}


def test_the_revision_follows_the_credential_encryption_one(alembic_config):
    from alembic.script import ScriptDirectory

    script = ScriptDirectory.from_config(alembic_config)

    assert script.get_revision(REVISION).down_revision == PARENT
    assert len(script.get_heads()) == 1


def test_upgrade_adds_the_columns_and_downgrade_removes_them(alembic_config, scratch_database):  # noqa: F811
    from alembic import command

    engine = scratch_database
    with _existing_loggers_survive():
        command.upgrade(alembic_config, PARENT)
        assert "share_token_hash" not in columns(engine)

        command.upgrade(alembic_config, REVISION)
        found = columns(engine)
        assert found["share_token_hash"]["nullable"]
        assert found["shared_at"]["nullable"]
        assert indexes(engine)[INDEX]["unique"]
        assert indexes(engine)[INDEX]["column_names"] == ["share_token_hash"]

        command.downgrade(alembic_config, PARENT)
        assert "share_token_hash" not in columns(engine)
        assert "shared_at" not in columns(engine)
        assert INDEX not in indexes(engine)

        command.upgrade(alembic_config, REVISION)
        assert "share_token_hash" in columns(engine)


def test_upgrade_is_safe_to_run_twice(alembic_config, scratch_database):  # noqa: F811
    """A deploy that failed part-way re-runs the revision on a half-applied schema."""
    from alembic import command

    engine = scratch_database
    with _existing_loggers_survive():
        command.upgrade(alembic_config, REVISION)
        with engine.begin() as connection:
            connection.exec_driver_sql("DELETE FROM alembic_version")
            connection.exec_driver_sql(f"INSERT INTO alembic_version VALUES ('{PARENT}')")

        command.upgrade(alembic_config, REVISION)

        assert "share_token_hash" in columns(engine)
        assert INDEX in indexes(engine)


def test_many_unshared_repositories_do_not_collide(alembic_config, scratch_database):  # noqa: F811
    """NULL digests are not equal to one another, so the unique index allows any number."""
    from alembic import command

    engine = scratch_database
    with _existing_loggers_survive():
        command.upgrade(alembic_config, REVISION)
        with engine.begin() as connection:
            connection.exec_driver_sql(
                "INSERT INTO users (id, email, name, password) VALUES "
                "(gen_random_uuid(), 'a@example.com', 'A', 'x')"
            )
            for index in range(2):
                connection.exec_driver_sql(
                    "INSERT INTO repositories (user_id, github_url, name) "
                    f"SELECT id, 'https://github.com/o/r{index}', 'r{index}' FROM users"
                )
            connection.exec_driver_sql(
                "UPDATE repositories SET share_token_hash = repeat('a', 64) WHERE name = 'r0'"
            )
            with pytest.raises(IntegrityError):
                connection.exec_driver_sql(
                    "UPDATE repositories SET share_token_hash = repeat('a', 64) WHERE name = 'r1'"
                )
