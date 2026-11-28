"""The application assembles correctly: routers mounted, middleware installed.

Routers are identified by their ``tags`` rather than their path prefix. Seven of the
ten routers are mounted under ``/api/v1/repository`` (repository, chat, glossary, graph,
guide, ownership, stats), so prefix matching cannot tell them apart -- a missing
``glossary`` router would look identical to a missing ``stats`` router.
"""

import pytest
from fastapi.middleware.cors import CORSMiddleware
from fastapi.routing import APIRoute
from starlette.routing import Mount, WebSocketRoute

from app.main import app
from app.mcp.server import McpBarePathMiddleware
from app.middleware.auth import AuthMiddleware

pytestmark = pytest.mark.smoke

# Endpoints mounted under /api/v1. Deliberate tripwire: update when a route is added
# or removed so that an accidental drop shows up as a failing test, not a silent gap.
# 27 -> 29 with the auto-update PATCH and the sync-now POST under
# ``/api/v1/repository/{repo_id}/...``.
# 29 -> 32 with the AI credentials GET/PUT/DELETE under ``/api/v1/auth/me``.
# 32 -> 33 with the public contact POST under ``/api/v1/contact``.
# 33 -> 36 with the push-token GET/POST/DELETE under ``/api/v1/push/token``.
# 36 -> 38 with the agent settings GET/PUT under ``/api/v1/auth/me``.
# 38 -> 41 with the chat stream POST and the agent-run list and replay GETs under
# ``/api/v1/repository/{repo_id}/...``.
# 41 -> 42 with the chat message changes GET under ``/api/v1/repository/{repo_id}/chat/...``.
# 42 -> 45 with the MCP token GET/POST/DELETE under ``/api/v1/auth/me/mcp-tokens``.
# The MCP endpoint at ``/mcp`` is a ``Mount``, not an ``APIRoute``, so it is not counted.
# 45 -> 50 with the conversation list, create, rename, delete and messages routes under
# ``/api/v1/repository/{repo_id}/conversations``.
# 50 -> 53 with the per-file detail route, account deletion (``DELETE /auth/me``)
# and the repository card's graph thumbnail.
# 53 -> 66 with the owner's share-link routes (status, on, regenerate, off) and the nine
# public read-only routes under ``/api/v1/share/{token}``.
EXPECTED_API_ROUTE_COUNT = 66

EXPECTED_TAGS = {
    "agent",
    "auth",
    "chat",
    "contact",
    "github",
    "glossary",
    "graph",
    "guide",
    "ownership",
    "push",
    "repository",
    "stats",
}

# One representative path per router group, so a router that mounts zero routes is
# caught even if its tag is registered.
REPRESENTATIVE_PATHS = {
    "/healthz",
    "/api/v1/auth/login",
    "/api/v1/auth/me",
    "/api/v1/auth/me/mcp-tokens",
    "/api/v1/auth/me/mcp-tokens/{token_id}",
    "/api/v1/contact",
    "/api/v1/github/repos",
    "/api/v1/repository",
    "/api/v1/repository/{repo_id}/graph",
    "/api/v1/repository/{repo_id}/glossary",
    "/api/v1/repository/{repo_id}/guide",
    "/api/v1/repository/{repo_id}/ownership",
    "/api/v1/repository/{repo_id}/stats",
    "/api/v1/repository/{repo_id}/share",
    "/api/v1/share/{token}",
    "/api/v1/share/{token}/graph",
    "/api/v1/repository/{repo_id}/chat",
    "/api/v1/repository/{repo_id}/chat/stream",
    "/api/v1/repository/{repo_id}/chat/{message_id}/changes",
    "/api/v1/repository/{repo_id}/agent-runs",
    "/api/v1/repository/{repo_id}/export/illume",
    "/api/v1/push/token",
    "/mcp",
}


def _api_routes():
    return [
        route
        for route in app.routes
        if isinstance(route, APIRoute) and route.path.startswith("/api/v1")
    ]


def _mounted_tags() -> set[str]:
    tags: set[str] = set()
    for route in _api_routes():
        tags.update(route.tags or [])
    return tags


def test_app_imports_and_carries_routes():
    assert _api_routes(), "no versioned routes were mounted"


def test_every_router_tag_is_present():
    missing = EXPECTED_TAGS - _mounted_tags()

    assert not missing, f"routers missing from the app: {sorted(missing)}"


def test_representative_paths_are_mounted():
    mounted = {route.path for route in app.routes}

    missing = REPRESENTATIVE_PATHS - mounted

    assert not missing, f"expected paths not mounted: {sorted(missing)}"


def test_api_route_count_is_stable():
    """Guards against a route being silently dropped or duplicated."""
    assert len(_api_routes()) == EXPECTED_API_ROUTE_COUNT


def test_websocket_route_is_mounted():
    ws_routes = [r for r in app.routes if isinstance(r, WebSocketRoute)]

    assert [r.path for r in ws_routes] == ["/api/v1/ws/ingest/{repo_id}"]


def test_the_mcp_endpoint_is_a_mount():
    [mount] = [r for r in app.routes if getattr(r, "path", None) == "/mcp"]

    assert isinstance(mount, Mount)


def test_auth_and_cors_middleware_are_installed():
    installed = {middleware.cls for middleware in app.user_middleware}

    assert AuthMiddleware in installed
    assert CORSMiddleware in installed
    assert McpBarePathMiddleware in installed


async def test_openapi_schema_is_served_and_parses(client):
    response = await client.get("/openapi.json")

    assert response.status_code == 200
    schema = response.json()
    assert schema["info"]["title"]
    assert "/healthz" in schema["paths"]
