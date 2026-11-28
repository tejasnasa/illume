"""Per-client rate limit for the public share routes.

The share routes need no account, and the graph route has no cache and no node
cap, so an anonymous caller could otherwise ask for it as fast as the server
answers. Counters are fixed-window and live in Redis, keyed on the client's IP
address. The limiter is best-effort, like the MCP one: when Redis is
unreachable the request is allowed and a warning is logged.

The address comes from the first ``X-Forwarded-For`` entry when one is present.
The web client's server renders share pages and forwards the visitor's address
in that header, and a reverse proxy in front of the API appends its own peer
(the web server) after it, so the first entry is the visitor in both a browser's
direct call and a server-rendered one; the last entry would put every
server-rendered visitor in the web server's bucket. A caller can send any value,
so this throttles abuse by honest clients and does not stop a determined one.
"""

from __future__ import annotations

import asyncio
import logging
import math
import time
from collections.abc import Callable
from typing import Any

from fastapi import HTTPException, Request

from app.core.redis import get_async_redis

logger = logging.getLogger(__name__)

SHARE_REQUESTS_PER_MINUTE = 120
"""Requests one client address may make to the public share routes per minute."""

_WINDOW_SECONDS = 60
_REDIS_TIMEOUT_SECONDS = 2.0
_EXPIRY_SLACK_SECONDS = 5
_UNKNOWN_CLIENT = "unknown"


def client_address(request: Request) -> str:
    """The address a request is counted against.

    Args:
        request: The incoming request.

    Returns:
        The first ``X-Forwarded-For`` entry, else the socket peer, else
        ``unknown``.
    """
    forwarded = request.headers.get("x-forwarded-for", "")
    first = forwarded.split(",", 1)[0].strip()
    if first:
        return first[:64]
    return request.client.host if request.client else _UNKNOWN_CLIENT


def window_key(address: str, now: float) -> str:
    """The Redis key of the counter for ``address`` in the window holding ``now``."""
    return f"share:rl:{address}:{int(now // _WINDOW_SECONDS) * _WINDOW_SECONDS}"


async def check_rate_limit(
    address: str, redis_factory: Callable[[], Any] | None = None
) -> int | None:
    """Count one request against the limit.

    Args:
        address: The client address.
        redis_factory: Returns a fresh async Redis client, closed after the check;
            defaults to the application's.

    Returns:
        Whole seconds until the window ends when the limit is reached, else
        ``None``.
    """
    try:
        client = (redis_factory or get_async_redis)()
        try:
            async with asyncio.timeout(_REDIS_TIMEOUT_SECONDS):
                now = time.time()
                key = window_key(address, now)
                pipe = client.pipeline(transaction=True)
                pipe.incr(key)
                pipe.expire(key, _WINDOW_SECONDS + _EXPIRY_SLACK_SECONDS)
                count = (await pipe.execute())[0]
                if count > SHARE_REQUESTS_PER_MINUTE:
                    window_end = (int(now // _WINDOW_SECONDS) + 1) * _WINDOW_SECONDS
                    return max(1, math.ceil(window_end - now))
        finally:
            await client.aclose()
    except Exception:
        logger.warning("share rate limiter unavailable; allowing the request", exc_info=True)
    return None


async def enforce_share_rate_limit(request: Request) -> None:
    """Dependency refusing a client that is over the limit.

    Raises:
        HTTPException: 429 with a ``Retry-After`` header.
    """
    retry_after = await check_rate_limit(client_address(request))
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail="Too many requests. Try again shortly.",
            headers={"Retry-After": str(retry_after)},
        )
