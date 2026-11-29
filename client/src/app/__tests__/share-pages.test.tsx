import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import SharedChatPage from "@/app/share/[token]/chat/page";
import SharedExplorerPage from "@/app/share/[token]/explorer/page";
import SharedGlossaryPage from "@/app/share/[token]/glossary/page";
import SharedGraphPage from "@/app/share/[token]/graph/page";
import ShareLayout, { metadata } from "@/app/share/[token]/layout";
import SharedOverviewPage from "@/app/share/[token]/page";
import ShareNotFound from "@/app/share/not-found";

const api = vi.hoisted(() => ({
  repository: vi.fn(),
  guide: vi.fn(),
  stats: vi.fn(),
  activity: vi.fn(),
  graph: vi.fn(),
  glossary: vi.fn(),
}));

vi.mock("@/api/share", () => ({
  getSharedRepository: api.repository,
  getSharedGuide: api.guide,
  getSharedStats: api.stats,
  getSharedActivity: api.activity,
  getSharedGraph: api.graph,
  getSharedGlossary: api.glossary,
}));

class NotFoundSignal extends Error {}
vi.mock("next/navigation", () => ({
  usePathname: () => "/share/tok",
  useRouter: () => ({ push: vi.fn() }),
  notFound: () => {
    throw new NotFoundSignal("NEXT_NOT_FOUND");
  },
}));

vi.mock("@/components/BackgroundGraph", () => ({
  default: () => <div data-testid="bg" />,
}));
vi.mock("@/components/GraphClient", () => ({
  default: (props: Record<string, unknown>) => (
    <div
      data-testid="graph-client"
      data-readonly={String(props.readOnly)}
      data-base={String(props.basePath)}
    >
      {props.notice as React.ReactNode}
    </div>
  ),
}));
vi.mock("@/components/share/SharedChat", () => ({
  default: (props: { repoName: string; suggestions: string[] }) => (
    <div data-testid="shared-chat" data-name={props.repoName}>
      {props.suggestions.map((q) => (
        <p key={q}>{q}</p>
      ))}
    </div>
  ),
}));
vi.mock("@/components/ExplorerClient", () => ({
  default: (props: Record<string, unknown>) => (
    <div
      data-testid="explorer-client"
      data-readonly={String(props.readOnly)}
      data-base={String(props.basePath)}
      data-source={String(props.source)}
      data-functions={Object.keys(props)
        .filter((key) => typeof props[key] === "function")
        .join(",")}
    />
  ),
}));

const REPO = {
  name: "app",
  github_url: "https://github.com/acme/app",
  status: "ready",
  primary_language: "python",
  detected_stack: { languages: ["Python"] },
  architecture_summary: "A small web app.",
  ingested_branch: "main",
  ingested_commit_sha: "abc1234def",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  last_synced_at: null,
};
const GRAPH = {
  nodes: [],
  links: [],
  metadata: { total_nodes: 0, total_edges: 0, clusters: 0 },
};
const params = Promise.resolve({ token: "tok" });
const ok = <T,>(data: T) => ({ ok: true as const, data });
const fail = (status: number) => ({ ok: false as const, status });

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.repository.mockResolvedValue(ok(REPO));
  api.graph.mockResolvedValue(ok(GRAPH));
  api.guide.mockResolvedValue(
    ok({
      reading_order: [
        {
          position: 1,
          file_path: "app/main.py",
          annotation: "Entry.",
          fan_in: 0,
        },
      ],
      critical_files: [],
      architecture_brief: { external_integrations: [] },
    }),
  );
  api.stats.mockResolvedValue(fail(500));
  api.activity.mockResolvedValue(ok([]));
  api.glossary.mockResolvedValue(
    ok({
      entries: [
        {
          id: "1",
          name: "Widget",
          definition: "A widget.",
          file_path: "a.py",
          line_number: 1,
          symbol_id: null,
        },
      ],
      total: 1,
      page: 1,
      page_size: 10,
      letters: ["W"],
    }),
  );
});

describe("share layout", () => {
  it("wraps the pages in the banner and the public navigation", async () => {
    render(await ShareLayout({ params, children: <p>page body</p> }));

    expect(screen.getByText(/read-only shared view/i)).toBeInTheDocument();
    expect(screen.getByText("page body")).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Shared repository" }),
    ).toBeInTheDocument();
    // Chat is listed, but only ever as the shared, switched-off page.
    for (const link of screen.getAllByRole("link", { name: /chat/i })) {
      expect(link).toHaveAttribute("href", "/share/tok/chat");
    }
  });

  it("keeps the page out of search indexes and the link out of referrers", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.referrer).toBe("no-referrer");
  });

  it("is a 404 for a link that is wrong or switched off", async () => {
    api.repository.mockResolvedValue(fail(404));

    await expect(
      ShareLayout({ params, children: null }),
    ).rejects.toBeInstanceOf(NotFoundSignal);
  });

  it("says the repository is still being analysed", async () => {
    api.repository.mockResolvedValue(ok({ ...REPO, status: "parsing" }));

    render(await ShareLayout({ params, children: <p>page body</p> }));

    expect(
      screen.getByRole("heading", { name: /still being analysed/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText("page body")).not.toBeInTheDocument();
  });

  it("explains a 409 from the API the same way", async () => {
    api.repository.mockResolvedValue(fail(409));

    render(await ShareLayout({ params, children: null }));

    expect(
      screen.getByRole("heading", { name: /still being analysed/i }),
    ).toBeInTheDocument();
  });

  it("explains rate limiting and other failures", async () => {
    api.repository.mockResolvedValue(fail(429));
    const { unmount } = render(await ShareLayout({ params, children: null }));
    expect(
      screen.getByRole("heading", { name: /too many requests/i }),
    ).toBeInTheDocument();
    unmount();

    api.repository.mockResolvedValue(fail(0));
    render(await ShareLayout({ params, children: null }));
    expect(
      screen.getByRole("heading", { name: /could not load/i }),
    ).toBeInTheDocument();
  });

  it("still renders when only the decorative graph fails", async () => {
    api.graph.mockResolvedValue(fail(500));

    render(await ShareLayout({ params, children: <p>page body</p> }));

    expect(screen.getByText("page body")).toBeInTheDocument();
  });
});

describe("share not-found page", () => {
  it("is the friendly unavailable message", () => {
    render(<ShareNotFound />);

    expect(
      screen.getByRole("heading", { name: /link is not available/i }),
    ).toBeInTheDocument();
  });
});

describe("shared overview", () => {
  it("renders the brief and the reading order with links under the share path", async () => {
    render(await SharedOverviewPage({ params }));

    expect(
      screen.getByRole("heading", { name: "Architecture brief" }),
    ).toBeInTheDocument();
    expect(screen.getByText("A small web app.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /app\/main\.py/ })).toHaveAttribute(
      "href",
      "/share/tok/explorer?file=app%2Fmain.py",
    );
    expect(screen.getByRole("link", { name: /glossary →/i })).toHaveAttribute(
      "href",
      "/share/tok/glossary",
    );
  });

  it("offers no auto-update pill, chat or settings", async () => {
    render(await SharedOverviewPage({ params }));

    expect(screen.queryByText(/auto-update/i)).not.toBeInTheDocument();
    const hrefs = screen
      .getAllByRole("link")
      .map((a) => a.getAttribute("href") ?? "");
    expect(hrefs.filter((h) => /\/chat|\/settings|^\/repo\//.test(h))).toEqual(
      [],
    );
  });

  it("is a 404 for a link that is wrong", async () => {
    api.repository.mockResolvedValue(fail(404));

    await expect(SharedOverviewPage({ params })).rejects.toBeInstanceOf(
      NotFoundSignal,
    );
  });

  it("shows the still-analysing notice on a 409", async () => {
    api.repository.mockResolvedValue(fail(409));

    render(await SharedOverviewPage({ params }));

    expect(
      screen.getByRole("heading", { name: /still being analysed/i }),
    ).toBeInTheDocument();
  });
});

describe("shared glossary", () => {
  it("lists entries, with source links but no chat link, and searches the public route", async () => {
    render(
      await SharedGlossaryPage({ params, searchParams: Promise.resolve({}) }),
    );

    expect(screen.getByRole("heading", { name: "Widget" })).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /ask about it/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "W" })).toHaveAttribute(
      "href",
      expect.stringContaining("/share/tok/glossary?page=1&letter=W"),
    );
  });

  it("asks for the page and letter in the address", async () => {
    await SharedGlossaryPage({
      params,
      searchParams: Promise.resolve({ page: "3", letter: "W" }),
    });

    expect(api.glossary).toHaveBeenCalledWith("tok", 3, 10, "W");
  });

  it("shows a notice when the glossary cannot be loaded", async () => {
    api.glossary.mockResolvedValue(fail(409));

    render(
      await SharedGlossaryPage({ params, searchParams: Promise.resolve({}) }),
    );

    expect(
      screen.getByRole("heading", { name: /still being analysed/i }),
    ).toBeInTheDocument();
  });
});

describe("shared graph and explorer", () => {
  it("renders the graph read-only under the share path", async () => {
    render(
      await SharedGraphPage({
        params,
        searchParams: Promise.resolve({ level: "symbol" }),
      }),
    );

    const view = screen.getByTestId("graph-client");
    expect(view).toHaveAttribute("data-readonly", "true");
    expect(view).toHaveAttribute("data-base", "/share/tok");
    expect(api.graph).toHaveBeenCalledWith("tok", "symbol");
  });

  it("falls back to the file level for an unknown level", async () => {
    await SharedGraphPage({
      params,
      searchParams: Promise.resolve({ level: "x" }),
    });

    expect(api.graph).toHaveBeenCalledWith("tok", "file");
  });

  it("renders the explorer read-only under the share path", async () => {
    render(
      await SharedExplorerPage({ params, searchParams: Promise.resolve({}) }),
    );

    const view = screen.getByTestId("explorer-client");
    expect(view).toHaveAttribute("data-readonly", "true");
    expect(view).toHaveAttribute("data-base", "/share/tok");
  });

  it("names the share routes as the explorer's source and passes it no functions", async () => {
    // A server page cannot hand functions to a client component: Next.js fails the
    // whole render with a 500, which a mocked component would never notice.
    render(
      await SharedExplorerPage({ params, searchParams: Promise.resolve({}) }),
    );

    const view = screen.getByTestId("explorer-client");
    expect(view).toHaveAttribute("data-source", "share");
    expect(view).toHaveAttribute("data-functions", "");
  });

  it("shows an error card when the explorer's graph is missing", async () => {
    api.graph.mockResolvedValue(fail(500));

    render(
      await SharedExplorerPage({ params, searchParams: Promise.resolve({}) }),
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      /failed to load file explorer data/i,
    );
  });

  it("is a 404 on every page for a wrong link", async () => {
    api.repository.mockResolvedValue(fail(404));

    await expect(
      SharedGraphPage({ params, searchParams: Promise.resolve({}) }),
    ).rejects.toBeInstanceOf(NotFoundSignal);
    await expect(
      SharedExplorerPage({ params, searchParams: Promise.resolve({}) }),
    ).rejects.toBeInstanceOf(NotFoundSignal);
    await expect(
      SharedGlossaryPage({ params, searchParams: Promise.resolve({}) }),
    ).rejects.toBeInstanceOf(NotFoundSignal);
  });
});

describe("shared graph notice", () => {
  it("lays the read-only notice over the graph instead of above it", async () => {
    render(
      await SharedGraphPage({ params, searchParams: Promise.resolve({}) }),
    );

    expect(screen.getByTestId("graph-client")).toContainElement(
      screen.getByRole("note"),
    );
    expect(screen.getByRole("note")).toHaveTextContent(
      /read-only shared view/i,
    );
  });
});

describe("shared chat", () => {
  it("renders the switched-off chat with starter questions from the guide", async () => {
    api.guide.mockResolvedValue(
      ok({
        reading_order: [],
        critical_files: [{ file_path: "app/core.py" }],
        architecture_brief: { external_integrations: [] },
      }),
    );

    render(await SharedChatPage({ params }));

    const chat = screen.getByTestId("shared-chat");
    expect(chat).toHaveAttribute("data-name", "app");
    expect(chat).toHaveTextContent(/app\/core\.py/);
  });

  it("still renders when the guide is missing", async () => {
    api.guide.mockResolvedValue(fail(500));

    render(await SharedChatPage({ params }));

    expect(screen.getByTestId("shared-chat")).toBeInTheDocument();
  });

  it("is a 404 for a wrong link", async () => {
    api.repository.mockResolvedValue(fail(404));

    await expect(SharedChatPage({ params })).rejects.toBeInstanceOf(
      NotFoundSignal,
    );
  });

  it("shows a notice when the repository cannot be loaded", async () => {
    api.repository.mockResolvedValue(fail(429));

    render(await SharedChatPage({ params }));

    expect(
      screen.getByRole("heading", { name: /too many requests/i }),
    ).toBeInTheDocument();
  });
});
