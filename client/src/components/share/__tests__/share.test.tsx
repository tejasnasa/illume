import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import ShareBanner, {
  isFullHeightSharePath,
  ReadOnlyPanel,
} from "@/components/share/ShareBanner";
import ShareNavbar from "@/components/share/ShareNavbar";
import ShareNotice, { noticeKindFor } from "@/components/share/ShareNotice";

const path = vi.hoisted(() => ({ value: "/share/tok" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.value }));

describe("ShareBanner", () => {
  it("says the view is read-only and links to sign-up", () => {
    render(<ShareBanner />);

    expect(screen.getByText(/read-only shared view/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: /sign up to analyse your own repositories/i,
      }),
    ).toHaveAttribute("href", "/login");
  });

  it("steps aside on the full-height graph and chat pages", () => {
    for (const page of ["/share/tok/graph", "/share/tok/chat"]) {
      path.value = page;
      const { container, unmount } = render(<ShareBanner />);
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
    path.value = "/share/tok";
  });

  it("knows which sections fill the screen", () => {
    expect(isFullHeightSharePath("/share/tok/graph")).toBe(true);
    expect(isFullHeightSharePath("/share/tok/chat")).toBe(true);
    expect(isFullHeightSharePath("/share/tok")).toBe(false);
    expect(isFullHeightSharePath("/share/tok/glossary")).toBe(false);
    expect(isFullHeightSharePath(null)).toBe(false);
  });
});

describe("ReadOnlyPanel", () => {
  it("carries the same notice and sign-up link in a compact panel", () => {
    render(<ReadOnlyPanel />);

    expect(screen.getByRole("note")).toHaveTextContent(
      /read-only shared view/i,
    );
    expect(screen.getByRole("link", { name: /sign up/i })).toHaveAttribute(
      "href",
      "/login",
    );
  });
});

describe("ShareNavbar", () => {
  const props = {
    token: "tok",
    githubUrl: "https://github.com/acme/app",
    name: "app",
  };

  it("offers every section under the share path, chat included", () => {
    render(<ShareNavbar {...props} />);

    for (const [label, href] of [
      ["Overview", "/share/tok"],
      ["Chat", "/share/tok/chat"],
      ["Graph", "/share/tok/graph"],
      ["Explorer", "/share/tok/explorer"],
      ["Glossary", "/share/tok/glossary"],
    ]) {
      const links = screen.getAllByRole("link", { name: label });
      expect(links.length).toBeGreaterThan(0);
      for (const link of links) expect(link).toHaveAttribute("href", href);
    }
  });

  it("has no settings or owner links", () => {
    render(<ShareNavbar {...props} />);

    expect(
      screen.queryByRole("link", { name: /settings/i }),
    ).not.toBeInTheDocument();
    const hrefs = screen
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"));
    expect(
      hrefs.filter((h) => h?.startsWith("/repo") || h === "/dashboard"),
    ).toEqual([]);
  });

  it("marks the current section", () => {
    path.value = "/share/tok/graph";
    render(<ShareNavbar {...props} />);

    const current = screen.getAllByRole("link", { name: "Graph" });
    expect(
      current.every((a) => a.getAttribute("aria-current") === "page"),
    ).toBe(true);
    path.value = "/share/tok";
  });

  it("shows the owner and name from the GitHub URL", () => {
    render(<ShareNavbar {...props} />);

    expect(screen.getByRole("link", { name: /acme\/\s*app/ })).toHaveAttribute(
      "href",
      "/share/tok",
    );
  });
});

describe("noticeKindFor", () => {
  it.each([
    [404, "unavailable"],
    [409, "analysing"],
    [429, "busy"],
    [500, "error"],
    [0, "error"],
  ] as const)("maps %i to %s", (status, kind) => {
    expect(noticeKindFor(status)).toBe(kind);
  });
});

describe("ShareNotice", () => {
  it("explains a link that is wrong or switched off", () => {
    render(<ShareNotice kind="unavailable" />);

    expect(
      screen.getByRole("heading", { name: /link is not available/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/turned sharing off/i)).toBeInTheDocument();
  });

  it("explains a repository that is still being analysed", () => {
    render(<ShareNotice kind="analysing" />);

    expect(
      screen.getByRole("heading", { name: /still being analysed/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /check again/i }),
    ).toBeInTheDocument();
  });

  it("explains being rate limited", () => {
    render(<ShareNotice kind="busy" />);

    expect(
      screen.getByRole("heading", { name: /too many requests/i }),
    ).toBeInTheDocument();
  });

  it("falls back to a generic error", () => {
    render(<ShareNotice kind="error" />);

    expect(
      screen.getByRole("heading", { name: /could not load/i }),
    ).toBeInTheDocument();
  });
});
