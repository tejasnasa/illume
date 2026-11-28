"""Glossary browsing and search routes.

Exposes paginated, alphabetically ordered glossary entries per repository,
with optional exact file-path or first-letter filtering and case-insensitive
name/definition search.
"""

import logging
import uuid
from typing import Annotated, Literal

from app.api.deps import get_repo_for_user
from app.api.validation import NoControlCharacters, PageNumber
from app.core.database import get_async_db
from app.models import GlossaryEntry
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/repository", tags=["glossary"])

# What a name starting with anything other than an ASCII letter files under.
OTHER_INITIAL = "#"

# The values the letter filter accepts: one uppercase letter, or the catch-all.
Initial = Literal[
    "A",
    "B",
    "C",
    "D",
    "E",
    "F",
    "G",
    "H",
    "I",
    "J",
    "K",
    "L",
    "M",
    "N",
    "O",
    "P",
    "Q",
    "R",
    "S",
    "T",
    "U",
    "V",
    "W",
    "X",
    "Y",
    "Z",
    "#",
]


class GlossaryEntryResponse(BaseModel):
    """Single glossary term with its location and defining symbol."""

    id: uuid.UUID
    name: str
    definition: str
    file_path: str | None
    line_number: int | None
    symbol_id: uuid.UUID | None

    model_config = ConfigDict(from_attributes=True)


class GlossaryListResponse(BaseModel):
    """Paginated glossary page with total count for the query.

    Attributes:
        letters: The initials that have at least one term, in order, so a
            letter filter can disable the rest. Only the browse route fills
            it; search leaves it empty.
    """

    entries: list[GlossaryEntryResponse]
    total: int
    page: int
    page_size: int
    letters: list[str] = []


def _initial(name: str) -> str:
    """Return the letter a name files under, or the catch-all for the rest."""
    first = name[:1].upper()
    return first if "A" <= first <= "Z" else OTHER_INITIAL


async def load_glossary_page(
    db: AsyncSession,
    repo_id: uuid.UUID,
    page: int,
    page_size: int,
    file_path: str | None,
    letter: str | None,
) -> GlossaryListResponse:
    """Browse glossary entries alphabetically with pagination.

    Shared by the owner's route and the public share route. The caller has
    already established who may see the repository.

    Args:
        db: Async database session.
        repo_id: ID of the repository whose glossary to browse.
        page: 1-indexed page number.
        page_size: Entries per page.
        file_path: Optional exact file-path filter.
        letter: Optional first-letter filter; ``#`` keeps names that start
            with anything but an ASCII letter.

    Returns:
        Paginated entries plus total count, and the initials present before
        the letter filter applies.
    """
    # Rows named after the parser's fallback predate the builder filter and can
    # still be in the table; excluding them here keeps them out of both the page
    # and the count that drives pagination.
    base_query = select(GlossaryEntry).where(
        GlossaryEntry.repository_id == repo_id,
        GlossaryEntry.name != "<anonymous>",
    )

    if file_path is not None:
        base_query = base_query.where(GlossaryEntry.file_path == file_path)

    # Read before the letter filter, so the rail still shows every letter on offer.
    initials_result = await db.execute(
        select(func.left(GlossaryEntry.name, 1)).where(base_query.whereclause).distinct()
    )
    present = {_initial(row[0] or "") for row in initials_result}
    letters = sorted(present - {OTHER_INITIAL}) + (
        [OTHER_INITIAL] if OTHER_INITIAL in present else []
    )

    starts_with_letter = GlossaryEntry.name.op("~")("^[A-Za-z]")
    if letter == OTHER_INITIAL:
        base_query = base_query.where(~starts_with_letter)
    elif letter is not None:
        base_query = base_query.where(func.upper(func.left(GlossaryEntry.name, 1)) == letter)

    # Count via subquery so the total reflects filters before pagination.
    count_result = await db.execute(select(func.count()).select_from(base_query.subquery()))
    total: int = count_result.scalar_one()

    rows_result = await db.execute(
        base_query.order_by(GlossaryEntry.name).offset((page - 1) * page_size).limit(page_size)
    )
    entries = rows_result.scalars().all()

    return GlossaryListResponse(
        entries=[GlossaryEntryResponse.model_validate(e) for e in entries],
        total=total,
        page=page,
        page_size=page_size,
        letters=letters,
    )


@router.get("/{repo_id}/glossary", response_model=GlossaryListResponse)
async def browse_glossary(
    request: Request,
    repo_id: uuid.UUID,
    page: PageNumber = 1,
    page_size: int = Query(50, ge=1, le=100),
    file_path: Annotated[
        str | None,
        Query(description="Filter entries by file path (exact match)"),
        NoControlCharacters,
    ] = None,
    letter: Annotated[
        Initial | None,
        Query(description="Only names starting with this letter; # for the rest"),
    ] = None,
    db: AsyncSession = Depends(get_async_db),
) -> GlossaryListResponse:
    """Browse glossary entries alphabetically with pagination.

    Args:
        request: Request carrying the authenticated user ID in state.
        repo_id: ID of the repository whose glossary to browse.
        page: 1-indexed page number.
        page_size: Entries per page (max 100).
        file_path: Optional exact file-path filter.
        letter: Optional first-letter filter, case-insensitive. ``#`` keeps
            names that start with anything but an ASCII letter.
        db: Async database session.

    Returns:
        Paginated entries plus total count, and the initials present before
        the letter filter applies.

    Raises:
        HTTPException: 401 if unauthenticated, 404 if the repo is not found.
    """
    user_id = getattr(request.state, "user_id", None)
    if not user_id:
        raise HTTPException(status_code=401, detail="Not authenticated")

    await get_repo_for_user(repo_id, user_id, db)
    return await load_glossary_page(db, repo_id, page, page_size, file_path, letter)


async def search_glossary_entries(
    db: AsyncSession, repo_id: uuid.UUID, q: str, page: int, page_size: int
) -> GlossaryListResponse:
    """Search glossary entries by name or definition substring.

    Shared by the owner's route and the public share route. The caller has
    already established who may see the repository.

    Args:
        db: Async database session.
        repo_id: ID of the repository whose glossary to search.
        q: Case-insensitive substring matched against name and definition.
        page: 1-indexed page number.
        page_size: Entries per page.

    Returns:
        Paginated matching entries plus total count.
    """
    escaped = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    pattern = f"%{escaped}%"

    base_query = select(GlossaryEntry).where(
        GlossaryEntry.repository_id == repo_id,
        GlossaryEntry.name != "<anonymous>",
        or_(
            GlossaryEntry.name.ilike(pattern, escape="\\"),
            GlossaryEntry.definition.ilike(pattern, escape="\\"),
        ),
    )

    count_result = await db.execute(select(func.count()).select_from(base_query.subquery()))
    total: int = count_result.scalar_one()

    rows_result = await db.execute(
        base_query.order_by(GlossaryEntry.name).offset((page - 1) * page_size).limit(page_size)
    )
    entries = rows_result.scalars().all()

    return GlossaryListResponse(
        entries=[GlossaryEntryResponse.model_validate(e) for e in entries],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{repo_id}/glossary/search", response_model=GlossaryListResponse)
async def search_glossary(
    request: Request,
    repo_id: uuid.UUID,
    q: Annotated[
        str,
        Query(
            min_length=1,
            description="Search term (matched against name and definition)",
        ),
        NoControlCharacters,
    ],
    page: PageNumber = 1,
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_async_db),
) -> GlossaryListResponse:
    """Search glossary entries by name or definition substring.

    Args:
        request: Request carrying the authenticated user ID in state.
        repo_id: ID of the repository whose glossary to search.
        q: Case-insensitive substring matched against name and definition.
        page: 1-indexed page number.
        page_size: Entries per page (max 100).
        db: Async database session.

    Returns:
        Paginated matching entries plus total count.

    Raises:
        HTTPException: 401 if unauthenticated, 404 if the repo is not found.
    """
    user_id = getattr(request.state, "user_id", None)
    if not user_id:
        raise HTTPException(status_code=401, detail="Not authenticated")

    await get_repo_for_user(repo_id, user_id, db)
    return await search_glossary_entries(db, repo_id, q, page, page_size)
