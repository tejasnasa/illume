"""Read-only share links for an analysed repository.

A share link is ``/share/`` followed by 256 bits of randomness. Only the
token's SHA-256 digest is stored on the repository row, as with personal MCP
tokens: with that much entropy a fast hash is enough, and the plaintext leaves
this module exactly once, from :func:`enable_sharing` or
:func:`regenerate_sharing`, and is never logged. A ``NULL`` digest means
sharing is off.

:func:`find_shared_repository` is the single place a presented token becomes a
repository on the public routes. Every function that writes **commits**, so a
caller cannot forget to persist it.
"""

from __future__ import annotations

import hashlib
import re
import secrets
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.repository import Repository

SHARE_PATH_PREFIX = "/share/"
"""Where the web client serves a shared repository; the token follows it."""

_TOKEN_PATTERN = re.compile(r"^[A-Za-z0-9_-]{43}$")
"""The shape of ``secrets.token_urlsafe(32)``, checked before any lookup."""


def generate_token() -> str:
    """Return a fresh share token: 256 bits, URL-safe, 43 characters."""
    return secrets.token_urlsafe(32)


def hash_token(plaintext: str) -> str:
    """Return the SHA-256 hex digest under which a token is stored.

    Args:
        plaintext: The token as it appears in the link.

    Returns:
        A 64-character lowercase hex string.
    """
    return hashlib.sha256(plaintext.encode("utf-8")).hexdigest()


def share_path(token: str) -> str:
    """Return the site-relative path of the link for ``token``."""
    return f"{SHARE_PATH_PREFIX}{token}"


def is_well_formed(token: str) -> bool:
    """Whether ``token`` has the shape a minted token has.

    Lets a malformed value be refused without a database read.
    """
    return bool(_TOKEN_PATTERN.fullmatch(token))


async def find_shared_repository(db: AsyncSession, token: str) -> Repository | None:
    """Resolve a presented token to the repository it shares.

    Args:
        db: Async database session.
        token: The token from the link.

    Returns:
        The repository, or ``None`` when the token is malformed, unknown, or
        sharing was turned off or regenerated since it was minted.
    """
    if not is_well_formed(token):
        return None
    return (
        await db.execute(select(Repository).where(Repository.share_token_hash == hash_token(token)))
    ).scalar_one_or_none()


async def _mint(db: AsyncSession, repo: Repository) -> str:
    """Store a new token's digest on ``repo`` and commit it; return the plaintext."""
    token = generate_token()
    repo.share_token_hash = hash_token(token)
    repo.shared_at = datetime.now(UTC)
    await db.commit()
    return token


async def enable_sharing(db: AsyncSession, repo: Repository) -> str | None:
    """Turn sharing on for a repository that is not already shared.

    Args:
        db: Async database session.
        repo: The repository, already checked to belong to the caller.

    Returns:
        The new token, or ``None`` when sharing was already on. The plaintext
        of an existing link is not recoverable, so a repeat call changes
        nothing; use :func:`regenerate_sharing` for a new link.
    """
    if repo.share_token_hash is not None:
        return None
    return await _mint(db, repo)


async def regenerate_sharing(db: AsyncSession, repo: Repository) -> str:
    """Mint a new link, invalidating any earlier one, and turn sharing on.

    Args:
        db: Async database session.
        repo: The repository, already checked to belong to the caller.

    Returns:
        The new token.
    """
    return await _mint(db, repo)


async def disable_sharing(db: AsyncSession, repo: Repository) -> None:
    """Turn sharing off: the link stops working and its digest is discarded.

    Args:
        db: Async database session.
        repo: The repository, already checked to belong to the caller.
    """
    repo.share_token_hash = None
    repo.shared_at = None
    await db.commit()
