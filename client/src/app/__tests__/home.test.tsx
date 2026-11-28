import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import Home from "@/app/page";

/**
 * The landing page is a client component that pulls in PNG assets, phosphor icons, and
 * motion. It is the most import-heavy route in the app, so mounting it is a cheap
 * smoke test that the whole client stack still resolves.
 */
describe("landing page", () => {
  it("renders the headline", () => {
    render(<Home />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /onboard engineers/i,
    );
  });

  it("links to login from the navigation", () => {
    render(<Home />);

    const loginLinks = screen.getAllByRole("link", { name: /login/i });

    expect(loginLinks.length).toBeGreaterThan(0);
    for (const link of loginLinks) {
      expect(link).toHaveAttribute("href", "/login");
    }
  });

  it("always offers the sample repository in the hero", () => {
    render(<Home />);

    const link = screen.getByRole("link", { name: /try it on a real repo/i });

    expect(link.getAttribute("href")).toMatch(/^\/share\/.+/);
  });

  it("links the sample repository from the navigation and the footer", () => {
    render(<Home />);

    const hero = screen.getByRole("link", { name: /try it on a real repo/i });
    const nav = screen.getByRole("navigation", { name: "Main" });
    const footer = screen.getByRole("navigation", { name: "Product" });

    for (const scope of [nav, footer]) {
      const link = Array.from(scope.querySelectorAll("a")).find((a) =>
        /^sample/i.test(a.textContent ?? ""),
      );
      expect(link).toHaveAttribute("href", hero.getAttribute("href"));
    }
  });

  it("renders every feature card", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", { name: /architecture brief/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /codebase glossary/i }),
    ).toBeInTheDocument();
  });

  it("points to the Android app and the MCP guide", () => {
    render(<Home />);

    expect(
      screen.getByRole("link", { name: /get the android app/i }),
    ).toHaveAttribute("href", "/mobile");
    expect(
      screen.getByRole("link", { name: /read the mcp guide/i }),
    ).toHaveAttribute("href", "/docs/mcp/server");
    expect(
      screen.getByRole("link", { name: /create a token/i }),
    ).toHaveAttribute("href", "/settings");
  });
});
