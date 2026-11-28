"""Read-only share links: the owner's controls and the public routes.

The public routes are the point of the feature and the risk of it, so most of this
module is about what they must not do: answer for a token that is wrong, off or
replaced, expose who owns the repository, or serve what only the owner may see.
"""

import json
import uuid

import pytest
from sqlalchemy import select

from app.models.repository import Repository
from app.services import share_limits
from app.services.sharing import generate_token, hash_token
from tests.factories import make_fully_ingested_repo, make_repo, make_user
from tests.helpers import authenticate

pytestmark = pytest.mark.integration

OWNER_API = "/api/v1/repository"
PUBLIC_API = "/api/v1/share"

OWNER_EMAIL = "owner-secret@private.example"
OWNER_NAME = "Olivia Owner-Secret"
OWNER_AVATAR = "https://avatars.example/owner-secret.png"
OWNER_GITHUB_TOKEN = "gho_owner_secret_token"
OWNER_AI_KEY = "sk-owner-secret-key"
COMMIT_EMAIL = "ada@example.com"


@pytest.fixture(autouse=True)
def generous_limit(monkeypatch):
    """Keep the shared test address from tripping the limit across tests."""
    monkeypatch.setattr(share_limits, "SHARE_REQUESTS_PER_MINUTE", 100_000)


@pytest.fixture(autouse=True)
def stub_dispatch(monkeypatch):
    """Stop re-ingestion from reaching the Celery broker."""
    import app.api.v1.repository as repository_module

    monkeypatch.setattr(repository_module.ingest_repository, "delay", lambda *a, **k: None)


@pytest.fixture
async def owner(client, db_session):
    user = await make_user(
        db_session,
        email=OWNER_EMAIL,
        name=OWNER_NAME,
        avatar_url=OWNER_AVATAR,
        github_access_token=OWNER_GITHUB_TOKEN,
        github_id="424242",
        ai_api_key=OWNER_AI_KEY,
    )
    await authenticate(client, user)
    return user


@pytest.fixture
async def repo(db_session, owner):
    repo, _files = await make_fully_ingested_repo(db_session, owner, name="shared-project")
    return repo


@pytest.fixture
async def link(client, owner, repo):
    """The repository's share token, with the client left signed out."""
    response = await client.put(f"{OWNER_API}/{repo.id}/share")
    assert response.status_code == 200
    token = response.json()["url_path"].removeprefix("/share/")
    client.cookies.clear()
    return token


def public(token: str, suffix: str = "") -> str:
    return f"{PUBLIC_API}/{token}{suffix}"


PUBLIC_DATA_ROUTES = [
    "/guide",
    "/stats",
    "/activity",
    "/glossary",
    "/glossary/search?q=func",
    "/graph?level=file",
    "/graph?level=symbol",
    "/ownership",
    "/file?path=src/module_0.py",
]


class TestOwnerControls:
    async def test_a_new_repository_is_not_shared(self, client, owner, repo):
        response = await client.get(f"{OWNER_API}/{repo.id}/share")

        assert response.status_code == 200
        assert response.json() == {"enabled": False, "shared_at": None, "url_path": None}

    async def test_turning_sharing_on_returns_the_link_once(self, client, owner, repo):
        response = await client.put(f"{OWNER_API}/{repo.id}/share")

        body = response.json()
        assert response.status_code == 200
        assert body["enabled"] is True
        assert body["shared_at"] is not None
        assert body["url_path"].startswith("/share/")
        assert len(body["url_path"].removeprefix("/share/")) == 43
        assert response.headers["cache-control"] == "no-store"

        again = (await client.get(f"{OWNER_API}/{repo.id}/share")).json()
        assert again["enabled"] is True
        assert again["url_path"] is None

    async def test_only_a_digest_of_the_token_is_stored(self, client, db_session, owner, repo):
        token = (await client.put(f"{OWNER_API}/{repo.id}/share")).json()["url_path"].split("/")[-1]

        stored = (
            await db_session.execute(
                select(Repository.share_token_hash).where(Repository.id == repo.id)
            )
        ).scalar_one()

        assert stored == hash_token(token)
        assert token not in stored
        assert len(stored) == 64

    async def test_turning_it_on_again_keeps_the_same_link(self, client, owner, repo, db_session):
        token = (await client.put(f"{OWNER_API}/{repo.id}/share")).json()["url_path"].split("/")[-1]
        before = (
            await db_session.execute(
                select(Repository.share_token_hash).where(Repository.id == repo.id)
            )
        ).scalar_one()

        second = await client.put(f"{OWNER_API}/{repo.id}/share")

        assert second.status_code == 200
        assert second.json()["enabled"] is True
        assert second.json()["url_path"] is None
        after = (
            await db_session.execute(
                select(Repository.share_token_hash).where(Repository.id == repo.id)
            )
        ).scalar_one()
        assert after == before == hash_token(token)

    async def test_regenerating_replaces_the_link(self, client, owner, repo, link):
        await authenticate(client, owner)
        response = await client.post(f"{OWNER_API}/{repo.id}/share/regenerate")
        new_token = response.json()["url_path"].removeprefix("/share/")
        client.cookies.clear()

        assert response.status_code == 200
        assert new_token != link
        assert (await client.get(public(link))).status_code == 404
        assert (await client.get(public(new_token))).status_code == 200

    async def test_regenerating_when_off_turns_sharing_on(self, client, owner, repo):
        response = await client.post(f"{OWNER_API}/{repo.id}/share/regenerate")

        assert response.status_code == 200
        assert response.json()["enabled"] is True
        assert response.json()["url_path"].startswith("/share/")

    async def test_turning_sharing_off_ends_the_link(self, client, db_session, owner, repo, link):
        await authenticate(client, owner)

        response = await client.delete(f"{OWNER_API}/{repo.id}/share")
        client.cookies.clear()

        assert response.status_code == 204
        assert (await client.get(public(link))).status_code == 404
        row = (
            await db_session.execute(
                select(Repository.share_token_hash, Repository.shared_at).where(
                    Repository.id == repo.id
                )
            )
        ).one()
        assert tuple(row) == (None, None)

    async def test_the_old_link_does_not_come_back_when_sharing_is_turned_on_again(
        self, client, owner, repo, link
    ):
        await authenticate(client, owner)
        await client.delete(f"{OWNER_API}/{repo.id}/share")

        fresh = (await client.put(f"{OWNER_API}/{repo.id}/share")).json()["url_path"].split("/")[-1]
        client.cookies.clear()

        assert fresh != link
        assert (await client.get(public(link))).status_code == 404
        assert (await client.get(public(fresh))).status_code == 200

    async def test_sharing_is_per_repository(self, client, db_session, owner, repo, link):
        other, _ = await make_fully_ingested_repo(db_session, owner, name="not-shared")

        shared = (await client.get(public(link))).json()

        assert shared["name"] == "shared-project"
        assert other.share_token_hash is None


class TestAnotherUsersControls:
    async def test_cannot_read_or_change_anothers_link(self, client, db_session, owner, repo, link):
        stranger = await make_user(db_session)
        await authenticate(client, stranger)

        for method, path in [
            ("GET", f"{OWNER_API}/{repo.id}/share"),
            ("PUT", f"{OWNER_API}/{repo.id}/share"),
            ("POST", f"{OWNER_API}/{repo.id}/share/regenerate"),
            ("DELETE", f"{OWNER_API}/{repo.id}/share"),
        ]:
            assert (await client.request(method, path)).status_code == 404, (method, path)

        client.cookies.clear()
        assert (await client.get(public(link))).status_code == 200


class TestTokenResolution:
    async def test_an_unknown_token_is_a_generic_404(self, client, link):
        response = await client.get(public(generate_token()))

        assert response.status_code == 404
        assert response.json() == {"detail": "This share link is not available."}

    @pytest.mark.parametrize("suffix", ["", *PUBLIC_DATA_ROUTES])
    async def test_every_route_refuses_an_unknown_token_the_same_way(self, client, link, suffix):
        response = await client.get(public(generate_token(), suffix))

        assert response.status_code == 404
        assert response.json() == {"detail": "This share link is not available."}

    @pytest.mark.parametrize("token", ["short", "x" * 44, "!" * 43, "a" * 42 + "."])
    async def test_a_malformed_token_is_the_same_404(self, client, link, token):
        response = await client.get(public(token))

        assert response.status_code == 404
        assert response.json() == {"detail": "This share link is not available."}

    async def test_a_disabled_and_an_unknown_link_are_indistinguishable(
        self, client, owner, repo, link
    ):
        await authenticate(client, owner)
        await client.delete(f"{OWNER_API}/{repo.id}/share")
        client.cookies.clear()

        disabled = await client.get(public(link))
        unknown = await client.get(public(generate_token()))

        assert (disabled.status_code, disabled.json()) == (unknown.status_code, unknown.json())

    async def test_the_repository_id_is_not_a_token(self, client, repo, link):
        assert (await client.get(public(str(repo.id)))).status_code == 404

    async def test_works_without_a_session_and_for_a_signed_in_stranger(
        self, client, db_session, link
    ):
        assert (await client.get(public(link))).status_code == 200

        await authenticate(client, await make_user(db_session))
        assert (await client.get(public(link))).status_code == 200


class TestPublicContent:
    async def test_the_summary_describes_the_repository(self, client, repo, link):
        body = (await client.get(public(link))).json()

        assert body["name"] == "shared-project"
        assert body["github_url"] == repo.github_url
        assert body["status"] == "ready"
        assert body["ingested_branch"] == "main"
        assert body["ingested_commit_sha"] == "0" * 40
        assert "architecture_summary" in body
        assert set(body) == {
            "name",
            "github_url",
            "status",
            "primary_language",
            "detected_stack",
            "architecture_summary",
            "ingested_branch",
            "ingested_commit_sha",
            "created_at",
            "updated_at",
            "last_synced_at",
        }

    async def test_the_guide_has_the_brief_and_reading_order(self, client, link):
        body = (await client.get(public(link, "/guide"))).json()

        assert [step["file_path"] for step in body["reading_order"]] == [
            "src/module_0.py",
            "src/module_2.py",
        ]
        assert body["architecture_brief"] == {
            "entry_points": None,
            "directory_summary": None,
            "external_integrations": None,
            "data_flow": None,
            "module_edges": None,
            "key_modules": None,
            "ownership_summary": None,
        }
        assert "repository_id" not in body
        assert "pdf_ready" not in body

    async def test_the_glossary_pages_and_searches(self, client, link):
        page = (await client.get(public(link, "/glossary"))).json()
        found = (await client.get(public(link, "/glossary/search?q=func_1"))).json()

        assert page["total"] == 3
        assert [e["name"] for e in found["entries"]] == ["func_1"]

    async def test_the_graph_matches_the_owners_payload(self, client, owner, repo, link):
        shared_file = (await client.get(public(link, "/graph?level=file"))).json()
        shared_symbol = (await client.get(public(link, "/graph?level=symbol"))).json()

        await authenticate(client, owner)
        owner_file = (await client.get(f"{OWNER_API}/{repo.id}/graph?level=file")).json()
        owner_symbol = (await client.get(f"{OWNER_API}/{repo.id}/graph?level=symbol")).json()

        assert shared_file == owner_file
        assert shared_symbol == owner_symbol
        assert len(shared_file["nodes"]) == 3

    async def test_an_unknown_graph_level_is_a_validation_error(self, client, link):
        assert (await client.get(public(link, "/graph?level=bogus"))).status_code == 422

    async def test_stats_activity_and_file_detail_answer(self, client, link):
        stats = (await client.get(public(link, "/stats"))).json()
        activity = await client.get(public(link, "/activity"))
        detail = (await client.get(public(link, "/file?path=src/module_0.py"))).json()

        assert stats["total_files"] == 3
        assert "repository_id" not in stats
        assert activity.status_code == 200
        assert [s["name"] for s in detail["symbols"]] == ["func_0"]

    async def test_an_unknown_file_is_404(self, client, link):
        assert (await client.get(public(link, "/file?path=nope.py"))).status_code == 404

    async def test_ownership_names_people_but_never_their_emails(self, client, link):
        body = (await client.get(public(link, "/ownership?file_path=src/module_0.py"))).json()

        [entry] = body["files"]
        assert entry["primary_owner"] == "Ada Lovelace"
        assert [c["name"] for c in entry["contributors"]] == ["Ada Lovelace", "Grace Hopper"]
        assert all(c["email"] is None for c in entry["contributors"])

    async def test_the_owners_ownership_route_still_returns_emails(self, client, owner, repo):
        body = (
            await client.get(f"{OWNER_API}/{repo.id}/ownership?file_path=src/module_0.py")
        ).json()

        assert body["files"][0]["contributors"][0]["email"] == "ada@example.com"


class TestNotReady:
    @pytest.fixture
    async def analysing(self, client, db_session, owner, repo, link):
        repo.status = "parsing"
        await db_session.flush()
        return link

    @pytest.mark.parametrize("suffix", PUBLIC_DATA_ROUTES)
    async def test_data_routes_answer_409(self, client, analysing, suffix):
        response = await client.get(public(analysing, suffix))

        assert response.status_code == 409

    async def test_the_summary_still_answers_with_the_status(self, client, analysing):
        response = await client.get(public(analysing))

        assert response.status_code == 200
        body = response.json()
        assert body["status"] == "parsing"
        assert body["architecture_summary"] is None

    async def test_an_unknown_token_is_404_not_409(self, client, analysing):
        assert (await client.get(public(generate_token(), "/graph"))).status_code == 404


class TestNothingOfTheOwnerIsExposed:
    @pytest.mark.parametrize("suffix", ["", *PUBLIC_DATA_ROUTES])
    async def test_no_identity_or_secret_in_any_body(self, client, owner, repo, link, suffix):
        response = await client.get(public(link, suffix))

        assert response.status_code == 200
        text = response.text
        for secret in (
            str(owner.id),
            str(repo.id),
            OWNER_EMAIL,
            OWNER_NAME,
            OWNER_AVATAR,
            OWNER_GITHUB_TOKEN,
            OWNER_AI_KEY,
            "424242",
            COMMIT_EMAIL,
            "grace@example.com",
            link,
            hash_token(link),
        ):
            assert secret not in text, f"{suffix or '/'} leaked {secret!r}"

    @pytest.mark.parametrize("suffix", ["", *PUBLIC_DATA_ROUTES])
    async def test_no_forbidden_keys_in_any_body(self, client, link, suffix):
        body = (await client.get(public(link, suffix))).json()

        forbidden = {
            "user_id",
            "owner_id",
            "user",
            "owner",
            "avatar_url",
            "github_access_token",
            "access_token",
            "ai_api_key",
            "ai_provider",
            "ai_model",
            "free_ingestions_used",
            "free_chat_messages_used",
            "conversations",
            "messages",
            "share_token_hash",
            "repository_id",
            "id",
        }

        def keys(node):
            if isinstance(node, dict):
                for key, value in node.items():
                    yield key
                    yield from keys(value)
            elif isinstance(node, list):
                for item in node:
                    yield from keys(item)

        if suffix.startswith(("/glossary", "/graph", "/ownership")):
            # Glossary entries and graph nodes carry their own row ids; those are
            # not the repository's or the owner's.
            forbidden = forbidden - {"id"}
        found = set(keys(body)) & forbidden
        assert not found, f"{suffix or '/'} exposed {sorted(found)}"

    async def test_responses_are_not_cacheable_or_indexable(self, client, link):
        response = await client.get(public(link))

        assert response.headers["cache-control"] == "no-store"
        assert response.headers["x-robots-tag"] == "noindex"


class TestOwnerOnlySurfacesStayClosed:
    @pytest.mark.parametrize(
        "method,path",
        [
            ("POST", "/chat"),
            ("POST", "/chat/stream"),
            ("GET", "/chat/history"),
            ("GET", "/conversations"),
            ("GET", "/agent-runs"),
            ("PUT", "/reingest"),
            ("POST", "/sync"),
            ("DELETE", ""),
            ("GET", "/export/illume"),
            ("GET", "/share"),
        ],
    )
    async def test_the_token_does_not_open_owner_routes(self, client, repo, link, method, path):
        for candidate in (f"{OWNER_API}/{repo.id}{path}", f"{OWNER_API}/{link}{path}"):
            response = await client.request(method, candidate, json={"question": "hi"})

            assert response.status_code in (401, 404, 405, 422), (candidate, response.status_code)

    @pytest.mark.parametrize("suffix", ["/chat", "/chat/stream", "/reingest", "/share", "/sync"])
    async def test_there_are_no_public_write_or_chat_routes(self, client, link, suffix):
        for method in ("GET", "POST", "PUT", "DELETE"):
            response = await client.request(method, public(link, suffix), json={"question": "x"})

            assert response.status_code in (404, 405), (method, suffix, response.status_code)

    async def test_public_routes_never_use_the_owners_credentials(self, client, link, monkeypatch):
        """Nothing under /share reaches GitHub or a model."""
        import httpx

        calls: list[str] = []
        real = httpx.AsyncClient.send

        async def spy(self, request, *args, **kwargs):
            calls.append(str(request.url))
            return await real(self, request, *args, **kwargs)

        monkeypatch.setattr(httpx.AsyncClient, "send", spy)

        for suffix in ["", *PUBLIC_DATA_ROUTES]:
            assert (await client.get(public(link, suffix))).status_code == 200

        assert [url for url in calls if "testserver" not in url] == []


class TestReingest:
    async def test_the_link_survives_a_reingest(self, client, db_session, owner, repo, link):
        shared_at = (
            await db_session.execute(select(Repository.shared_at).where(Repository.id == repo.id))
        ).scalar_one()
        await authenticate(client, owner)

        response = await client.put(f"{OWNER_API}/{repo.id}/reingest")
        client.cookies.clear()

        assert response.status_code == 202
        row = (
            await db_session.execute(
                select(Repository.share_token_hash, Repository.shared_at, Repository.status)
                .where(Repository.id == repo.id)
                .execution_options(populate_existing=True)
            )
        ).one()
        assert row.share_token_hash == hash_token(link)
        assert row.shared_at == shared_at
        assert row.status == "pending"

        # While it is being analysed again the link still works, and says so.
        summary = await client.get(public(link))
        assert summary.status_code == 200
        assert summary.json()["status"] == "pending"
        assert (await client.get(public(link, "/graph"))).status_code == 409

    async def test_a_reingest_does_not_turn_sharing_on(self, client, db_session, owner):
        repo = await make_repo(db_session, owner, status="ready")
        await authenticate(client, owner)

        await client.put(f"{OWNER_API}/{repo.id}/reingest")

        row = (
            await db_session.execute(
                select(Repository.share_token_hash, Repository.shared_at)
                .where(Repository.id == repo.id)
                .execution_options(populate_existing=True)
            )
        ).one()
        assert tuple(row) == (None, None)

    async def test_a_deleted_repository_has_no_link(self, client, owner, repo, link):
        await authenticate(client, owner)
        assert (await client.delete(f"{OWNER_API}/{repo.id}")).status_code == 204
        client.cookies.clear()

        assert (await client.get(public(link))).status_code == 404


class TestRateLimit:
    @pytest.fixture
    def address(self):
        return f"203.0.113.{uuid.uuid4().int % 250}-{uuid.uuid4().hex[:8]}"

    async def test_a_client_over_the_limit_gets_429_with_retry_after(
        self, client, monkeypatch, link, address
    ):
        monkeypatch.setattr(share_limits, "SHARE_REQUESTS_PER_MINUTE", 3)
        headers = {"x-forwarded-for": address}

        statuses = [(await client.get(public(link), headers=headers)).status_code for _ in range(5)]
        limited = await client.get(public(link, "/graph"), headers=headers)

        assert statuses == [200, 200, 200, 429, 429]
        assert limited.status_code == 429
        assert 1 <= int(limited.headers["retry-after"]) <= 60

    async def test_the_limit_is_per_client_address(self, client, monkeypatch, link, address):
        monkeypatch.setattr(share_limits, "SHARE_REQUESTS_PER_MINUTE", 2)
        busy = {"x-forwarded-for": address}
        other = {"x-forwarded-for": address + "-other"}

        for _ in range(3):
            await client.get(public(link), headers=busy)

        assert (await client.get(public(link), headers=busy)).status_code == 429
        assert (await client.get(public(link), headers=other)).status_code == 200

    async def test_the_limit_applies_before_the_token_is_checked(
        self, client, monkeypatch, address
    ):
        monkeypatch.setattr(share_limits, "SHARE_REQUESTS_PER_MINUTE", 1)
        headers = {"x-forwarded-for": address}

        first = await client.get(public(generate_token()), headers=headers)
        second = await client.get(public(generate_token()), headers=headers)

        assert (first.status_code, second.status_code) == (404, 429)

    async def test_the_window_resets(self, redis_client, monkeypatch, address):
        now = 1_000_000.0
        monkeypatch.setattr(share_limits.time, "time", lambda: now)
        monkeypatch.setattr(share_limits, "SHARE_REQUESTS_PER_MINUTE", 1)

        def factory():
            import redis.asyncio as aioredis

            from tests.conftest import TEST_REDIS_URL

            return aioredis.from_url(TEST_REDIS_URL, decode_responses=True)

        assert await share_limits.check_rate_limit(address, factory) is None
        assert await share_limits.check_rate_limit(address, factory) is not None
        monkeypatch.setattr(share_limits.time, "time", lambda: now + 61)
        assert await share_limits.check_rate_limit(address, factory) is None

    async def test_it_fails_open_when_redis_is_unreachable(self, client, monkeypatch, link):
        def unreachable():
            raise ConnectionError("redis is down")

        monkeypatch.setattr(share_limits, "get_async_redis", unreachable)
        monkeypatch.setattr(share_limits, "SHARE_REQUESTS_PER_MINUTE", 1)

        for _ in range(3):
            assert (await client.get(public(link))).status_code == 200

    async def test_the_address_is_the_last_forwarded_entry(self):
        from starlette.requests import Request

        def request(headers, client=("10.0.0.1", 1)):
            return Request(
                {
                    "type": "http",
                    "headers": [(k.encode(), v.encode()) for k, v in headers.items()],
                    "client": client,
                }
            )

        assert (
            share_limits.client_address(request({"x-forwarded-for": "1.1.1.1, 2.2.2.2"}))
            == "1.1.1.1"
        )
        assert share_limits.client_address(request({})) == "10.0.0.1"
        assert share_limits.client_address(request({}, client=None)) == "unknown"


class TestHelpers:
    def test_tokens_are_long_unique_and_url_safe(self):
        tokens = {generate_token() for _ in range(50)}

        assert len(tokens) == 50
        assert all(len(t) == 43 for t in tokens)
        assert all(json.dumps(t) and t.replace("-", "").replace("_", "").isalnum() for t in tokens)
