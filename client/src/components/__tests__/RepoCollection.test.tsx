import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import RepoCollection from "@/components/RepoCollection";
import { SAMPLE_SHARE_URL } from "@/lib/sample";
import type Repository from "@/types/repository";

vi.mock("@/components/ui/RepoCard", () => ({
  default: ({ repo }: { repo: Repository }) => <div>{repo.name}</div>,
  RepoRow: ({ repo }: { repo: Repository }) => <li>{repo.name}</li>,
}));

const REPO = {
  id: "1",
  name: "app",
  github_url: "https://github.com/acme/app",
  status: "ready",
} as unknown as Repository;

describe("RepoCollection", () => {
  it("offers the sample repository to an account with no repositories", () => {
    render(<RepoCollection repositories={[]} />);

    expect(screen.getByText(/no repositories yet/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /explore a sample repository/i }),
    ).toHaveAttribute("href", SAMPLE_SHARE_URL);
  });

  it("says nothing matches, without the sample card, when a filter hides everything", async () => {
    const user = userEvent.setup();
    render(<RepoCollection repositories={[REPO]} />);

    await user.type(screen.getByRole("searchbox"), "zzz");

    expect(
      screen.getByText("No repositories match that filter."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /explore a sample repository/i }),
    ).not.toBeInTheDocument();
  });
});
