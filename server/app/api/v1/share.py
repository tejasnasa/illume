"""Public, read-only routes for a repository shared by link.

Anyone holding a repository's share token can read its analysis without an
account. The token is the only credential: it is hashed and looked up, and an
unknown, malformed, regenerated or switched-off token is one generic 404, so
the response never says which. Everything served here is stored analysis. No
route reads file contents from GitHub, no route spends the owner's GitHub
token or AI key, and none calls a model; chat and the MCP server stay
owner-only.

The handlers reuse the loaders behind the owner's routes, so a shared view
cannot drift from the owner's. What differs is what is left out: no owner
identity, no internal repository id, no contributor emails.

Every route is rate limited per client address (see
:mod:`app.services.share_limits`) and answers with ``Cache-Control: no-store``
and ``X-Robots-Tag: noindex``.
"""

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.activity import ActivityResponse, load_recent_activity
from app.api.v1.file_detail import FileDetailResponse, load_file_detail
from app.api.v1.glossary import (
    GlossaryListResponse,
    Initial,
    load_glossary_page,
    search_glossary_entries,
)
from app.api.v1.graph import load_graph
from app.api.v1.guide import GuideResponse, build_guide_response
from app.api.v1.ownership import OwnershipMapResponse, load_ownership_map
from app.api.v1.stats import StatsResponse, build_repository_stats
from app.api.validation import NoControlCharacters, PageNumber
from app.core.database import get_async_db
from app.models.repository import Repository
from app.services.share_limits import enforce_share_rate_limit
from app.services.sharing import find_shared_repository

NOT_FOUND_DETAIL = "This share link is not available."
"""The one message for every reason a token does not resolve."""


async def _public_headers(response: Response) -> None:
    """Keep shared responses out of caches and search indexes."""
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Robots-Tag"] = "noindex"


router = APIRouter(
    prefix="/api/v1/share",
    tags=["share"],
    dependencies=[Depends(enforce_share_rate_limit), Depends(_public_headers)],
)


class SharedRepository(BaseModel):
    """What a share link reveals about the repository itself.

    Deliberately narrower than the owner's repository payload: no id, owner,
    repository number, sync internals or auto-update settings.
    """

    name: str
    github_url: str
    status: str
    primary_language: str | None
    detected_stack: dict | None
    architecture_summary: str | None
    ingested_branch: str | None
    ingested_commit_sha: str | None
    created_at: datetime
    updated_at: datetime
    last_synced_at: datetime | None

    model_config = ConfigDict(from_attributes=True)


Db = Annotated[AsyncSession, Depends(get_async_db)]


async def get_shared_repo(token: str, db: Db) -> Repository:
    """Resolve the path's token to its repository.

    Raises:
        HTTPException: 404 when the token does not resolve, for any reason.
    """
    repo = await find_shared_repository(db, token)
    if repo is None:
        raise HTTPException(status_code=404, detail=NOT_FOUND_DETAIL)
    return repo


SharedRepo = Annotated[Repository, Depends(get_shared_repo)]
"""The repository the path's token resolves to, whatever its status."""


async def get_ready_shared_repo(repo: SharedRepo) -> Repository:
    """Resolve the token and require a finished analysis.

    Raises:
        HTTPException: 404 as above; 409 while the repository is still being analysed.
    """
    if repo.status != "ready":
        raise HTTPException(status_code=409, detail="This repository is still being analysed.")
    return repo


ReadyRepo = Annotated[Repository, Depends(get_ready_shared_repo)]
"""The same, once its analysis has finished."""


@router.get("/{token}", response_model=SharedRepository)
async def get_shared_repository(repo: SharedRepo):
    """Return the shared repository's public summary.

    Answers for any status, so a visitor who arrives while the owner is
    re-analysing sees ``status`` rather than an error; the data routes below
    answer 409 until it is ``ready``. The brief is withheld until then.

    Args:
        repo: The repository the token resolves to.

    Returns:
        Name, GitHub URL, branch, commit, status, stack and timestamps.

    Raises:
        HTTPException: 404 if the token does not resolve.
    """
    summary = SharedRepository.model_validate(repo)
    if repo.status != "ready":
        summary.architecture_summary = None
    return summary


@router.get(
    "/{token}/guide",
    response_model=GuideResponse,
    response_model_exclude={"repository_id", "pdf_ready"},
)
async def get_shared_guide(
    repo: ReadyRepo,
    db: Db,
):
    """Return the architecture brief, reading order and critical files.

    Args:
        repo: The ready repository the token resolves to.
        db: Async database session.

    Returns:
        The parsed guide, without the internal id or the PDF flag.

    Raises:
        HTTPException: 404 if the token does not resolve or no guide exists,
            409 while the repository is still being analysed.
    """
    return await build_guide_response(db, repo.id)


@router.get(
    "/{token}/stats",
    response_model=StatsResponse,
    response_model_exclude={"repository_id"},
)
async def get_shared_stats(
    repo: ReadyRepo,
    db: Db,
):
    """Return file, language, contributor and dependency totals.

    Args:
        repo: The ready repository the token resolves to.
        db: Async database session.

    Returns:
        The totals, without the internal id.

    Raises:
        HTTPException: 404 if the token does not resolve, 409 while analysing.
    """
    return await build_repository_stats(db, repo.id)


@router.get("/{token}/activity", response_model=ActivityResponse)
async def get_shared_activity(
    repo: ReadyRepo,
    db: Db,
    limit: int = Query(default=6, ge=1, le=30),
):
    """Return the latest merged pull requests and commits, newest first.

    Args:
        limit: The most items to return.
        repo: The ready repository the token resolves to.
        db: Async database session.

    Returns:
        Up to ``limit`` activity items.

    Raises:
        HTTPException: 404 if the token does not resolve, 409 while analysing.
    """
    return await load_recent_activity(db, repo.id, limit)


@router.get("/{token}/glossary", response_model=GlossaryListResponse)
async def browse_shared_glossary(
    repo: ReadyRepo,
    db: Db,
    page: PageNumber = 1,
    page_size: int = Query(50, ge=1, le=100),
    file_path: Annotated[
        str | None,
        Query(description="Filter entries by file path (exact match)"),
        NoControlCharacters,
    ] = None,
    letter: Annotated[
        Initial | None, Query(description="Only names starting with this letter")
    ] = None,
):
    """Browse the glossary alphabetically with pagination.

    Args:
        page: 1-indexed page number.
        page_size: Entries per page (max 100).
        file_path: Optional exact file-path filter.
        letter: Optional first-letter filter; ``#`` keeps non-letters.
        repo: The ready repository the token resolves to.
        db: Async database session.

    Returns:
        Paginated entries plus total count and the initials present.

    Raises:
        HTTPException: 404 if the token does not resolve, 409 while analysing.
    """
    return await load_glossary_page(db, repo.id, page, page_size, file_path, letter)


@router.get("/{token}/glossary/search", response_model=GlossaryListResponse)
async def search_shared_glossary(
    repo: ReadyRepo,
    db: Db,
    q: Annotated[
        str,
        Query(min_length=1, description="Search term (matched against name and definition)"),
        NoControlCharacters,
    ],
    page: PageNumber = 1,
    page_size: int = Query(20, ge=1, le=100),
):
    """Search glossary entries by name or definition substring.

    Args:
        q: Case-insensitive substring.
        page: 1-indexed page number.
        page_size: Entries per page (max 100).
        repo: The ready repository the token resolves to.
        db: Async database session.

    Returns:
        Paginated matching entries plus total count.

    Raises:
        HTTPException: 404 if the token does not resolve, 409 while analysing.
    """
    return await search_glossary_entries(db, repo.id, q, page, page_size)


@router.get("/{token}/graph")
async def get_shared_graph(
    repo: ReadyRepo,
    db: Db,
    level: Annotated[str, Query(pattern="^(file|symbol)$")] = "file",
):
    """Build the dependency graph at file or symbol level.

    Args:
        level: ``file`` or ``symbol``.
        repo: The ready repository the token resolves to.
        db: Async database session.

    Returns:
        The same payload as the owner's graph route.

    Raises:
        HTTPException: 404 if the token does not resolve, 409 while analysing,
            500 if the graph build fails.
    """
    return await load_graph(db, repo.id, "symbol" if level == "symbol" else "file")


@router.get("/{token}/ownership", response_model=OwnershipMapResponse)
async def get_shared_ownership(
    repo: ReadyRepo,
    db: Db,
    page: PageNumber = 1,
    page_size: int = Query(50, ge=1, le=200),
    file_path: Annotated[str | None, Query(), NoControlCharacters] = None,
):
    """List per-file ownership, with each contributor's email removed.

    Args:
        page: 1-indexed page number.
        page_size: Entries per page (max 200).
        file_path: Optional exact file-path filter.
        repo: The ready repository the token resolves to.
        db: Async database session.

    Returns:
        Paginated ownership entries plus total count.

    Raises:
        HTTPException: 404 if the token does not resolve, 409 while analysing.
    """
    return await load_ownership_map(db, repo.id, page, page_size, file_path, include_emails=False)


@router.get("/{token}/file", response_model=FileDetailResponse)
async def get_shared_file_detail(
    repo: ReadyRepo,
    db: Db,
    path: str = Query(min_length=1, max_length=1024),
    commits: int = Query(default=3, ge=0, le=20),
):
    """Return a file's symbols and the latest commits that touched it.

    Reads only the stored analysis; the file's contents are not served.

    Args:
        path: Repository-relative path of the file.
        commits: The most commits to return.
        repo: The ready repository the token resolves to.
        db: Async database session.

    Returns:
        The file's functions, classes and methods, and its recent commits.

    Raises:
        HTTPException: 404 if the token does not resolve or the file is not
            found, 409 while analysing.
    """
    return await load_file_detail(db, repo.id, path, commits)
