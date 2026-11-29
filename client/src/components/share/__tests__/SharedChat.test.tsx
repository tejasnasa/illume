import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import SharedChat from "@/components/share/SharedChat";

vi.mock("@/components/PixelGraph", () => ({
  default: () => <div data-testid="pixel-graph" />,
}));
vi.mock("@/components/RepoGraphContext", () => ({
  useRepoGraph: () => ({
    nodes: [{ id: "a" }],
    links: [],
    metadata: { total_nodes: 1, total_edges: 0, clusters: 1 },
  }),
}));

const SUGGESTIONS = ["Where does a request start?", "What is critical?"];

describe("SharedChat", () => {
  it("greets with the repository name under the read-only strip", () => {
    render(<SharedChat repoName="flask" suggestions={SUGGESTIONS} />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /what would you like to know about flask/i,
    );
    expect(screen.getByRole("note")).toHaveTextContent(
      /read-only shared view/i,
    );
    expect(
      screen.getByRole("textbox", { name: /ask about the codebase/i }),
    ).toHaveAttribute("placeholder", "Chat is switched off on shared links");
    expect(screen.getByRole("link", { name: /sign up/i })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("disables every control", () => {
    render(<SharedChat repoName="flask" suggestions={SUGGESTIONS} />);

    expect(
      screen.getByRole("textbox", { name: /ask about the codebase/i }),
    ).toBeDisabled();
    for (const button of screen.getAllByRole("button")) {
      expect(button).toBeDisabled();
    }
    for (const question of SUGGESTIONS) {
      expect(screen.getByRole("button", { name: question })).toBeDisabled();
    }
  });

  it("does not send anything when a visitor tries", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();
    render(<SharedChat repoName="flask" suggestions={SUGGESTIONS} />);

    await user.click(screen.getByRole("button", { name: SUGGESTIONS[0] }));
    await user.click(screen.getByRole("button", { name: /send/i }));

    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("draws the repository's graph behind the chat", () => {
    render(<SharedChat repoName="flask" suggestions={SUGGESTIONS} />);

    expect(screen.getByTestId("pixel-graph")).toBeInTheDocument();
  });
});
