import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { BACKEND_URL } from "../../msw/handlers";
import { server } from "../../msw/server";

const incoming = vi.hoisted(() => ({ headers: new Headers() }));

vi.mock("next/headers", () => ({
  headers: async () => incoming.headers,
}));

const TOKEN = "a".repeat(43);
const BASE = `${BACKEND_URL}/api/v1/share/${TOKEN}`;

describe("shared repository fetches", () => {
  it("returns the parsed body for a shared repository", async () => {
    server.use(http.get(BASE, () => HttpResponse.json({ name: "demo", status: "ready" })));
    const { getSharedRepository } = await import("@/api/share");

    const result = await getSharedRepository(TOKEN);

    expect(result).toEqual({ ok: true, data: { name: "demo", status: "ready" } });
  });

  it.each([404, 409, 429])("reports a %i as a failed result, not an exception", async (status) => {
    server.use(http.get(`${BASE}/guide`, () => HttpResponse.json({ detail: "x" }, { status })));
    const { getSharedGuide } = await import("@/api/share");

    expect(await getSharedGuide(TOKEN)).toEqual({ ok: false, status });
  });

  it("reports status 0 when the API cannot be reached", async () => {
    server.use(http.get(`${BASE}/stats`, () => HttpResponse.error()));
    const { getSharedStats } = await import("@/api/share");

    expect(await getSharedStats(TOKEN)).toEqual({ ok: false, status: 0 });
  });

  it("never forwards the visitor's session cookie", async () => {
    incoming.headers = new Headers({ cookie: "access_token=secret", "x-forwarded-for": "203.0.113.9" });
    let seen: Headers | null = null;
    server.use(
      http.get(BASE, ({ request }) => {
        seen = request.headers;
        return HttpResponse.json({});
      }),
    );
    const { getSharedRepository } = await import("@/api/share");

    await getSharedRepository(TOKEN);

    expect(seen).not.toBeNull();
    expect(seen!.get("cookie")).toBeNull();
    expect(seen!.get("x-forwarded-for")).toBe("203.0.113.9");
  });

  it("builds the activity, graph and glossary routes", async () => {
    incoming.headers = new Headers();
    const urls: string[] = [];
    server.use(
      http.get(`${BASE}/activity`, ({ request }) => {
        urls.push(request.url);
        return HttpResponse.json({ items: [{ kind: "commit", title: "t" }] });
      }),
      http.get(`${BASE}/graph`, ({ request }) => {
        urls.push(request.url);
        return HttpResponse.json({ nodes: [], links: [] });
      }),
      http.get(`${BASE}/glossary`, ({ request }) => {
        urls.push(request.url);
        return HttpResponse.json({ entries: [], total: 0, page: 2, page_size: 10 });
      }),
    );
    const { getSharedActivity, getSharedGlossary, getSharedGraph } = await import("@/api/share");

    const activity = await getSharedActivity(TOKEN, 3);
    await getSharedGraph(TOKEN, "symbol");
    await getSharedGlossary(TOKEN, 2, 10, "A");

    expect(activity).toEqual({ ok: true, data: [{ kind: "commit", title: "t" }] });
    expect(urls.map((u) => new URL(u).search)).toEqual([
      "?limit=3",
      "?level=symbol",
      "?page=2&page_size=10&letter=A",
    ]);
  });
});
