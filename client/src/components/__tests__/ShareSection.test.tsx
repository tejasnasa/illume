import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ShareSection from "@/components/ShareSection";
import type { ShareStatus } from "@/types/share";

const actions = vi.hoisted(() => ({
  enableShare: vi.fn(),
  disableShare: vi.fn(),
  regenerateShare: vi.fn(),
}));

vi.mock("@/actions/shareLink", () => actions);

const OFF: ShareStatus = { enabled: false, shared_at: null, url_path: null };
const ON: ShareStatus = { enabled: true, shared_at: "2026-11-29T00:00:00Z", url_path: null };
const TOKEN_PATH = "/share/" + "t".repeat(43);

/** Stubs GitHub's anonymous lookup: 200 public, 404 private, other for unknown. */
function github(status: number | "network-error") {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      if (status === "network-error") throw new Error("offline");
      return new Response("{}", { status });
    }),
  );
}

function setup(initial: ShareStatus = OFF, githubUrl = "https://github.com/acme/app") {
  return render(<ShareSection repoId="repo-1" githubUrl={githubUrl} initialStatus={initial} />);
}

beforeEach(() => {
  github(200);
  Object.values(actions).forEach((fn) => fn.mockReset());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ShareSection", () => {
  it("starts off, with no link and no warning for a public repository", async () => {
    setup();

    const toggle = screen.getByRole("switch", { name: /share this repository/i });
    expect(toggle).not.toBeChecked();
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(screen.queryByRole("textbox", { name: /share link/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("turns sharing on and shows the full link with a copy button", async () => {
    actions.enableShare.mockResolvedValue({
      ok: true,
      status: { enabled: true, shared_at: "now", url_path: TOKEN_PATH },
    });
    const user = userEvent.setup();
    setup();

    await user.click(screen.getByRole("switch", { name: /share this repository/i }));

    const field = await screen.findByRole("textbox", { name: /share link/i });
    expect(field).toHaveValue(`${window.location.origin}${TOKEN_PATH}`);
    expect(actions.enableShare).toHaveBeenCalledWith("repo-1");
    expect(screen.getByRole("button", { name: /copy link/i })).toBeInTheDocument();
  });

  it("copies the link to the clipboard", async () => {
    actions.enableShare.mockResolvedValue({
      ok: true,
      status: { enabled: true, shared_at: "now", url_path: TOKEN_PATH },
    });
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("switch", { name: /share this repository/i }));
    await screen.findByRole("textbox", { name: /share link/i });
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();

    await user.click(screen.getByRole("button", { name: /copy link/i }));

    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}${TOKEN_PATH}`);
    expect(await screen.findByRole("button", { name: /copied/i })).toBeInTheDocument();
  });

  it("explains that an existing link cannot be shown again", () => {
    setup(ON);

    expect(screen.getByRole("switch", { name: /share this repository/i })).toBeChecked();
    expect(screen.getByText(/cannot be shown again/i)).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /share link/i })).not.toBeInTheDocument();
  });

  it("asks before replacing the link, and replaces it on confirm", async () => {
    actions.regenerateShare.mockResolvedValue({
      ok: true,
      status: { enabled: true, shared_at: "now", url_path: TOKEN_PATH },
    });
    const user = userEvent.setup();
    setup(ON);

    await user.click(screen.getByRole("button", { name: /new link/i }));
    expect(actions.regenerateShare).not.toHaveBeenCalled();
    expect(screen.getByText(/stops working immediately/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /create new link/i }));

    expect(actions.regenerateShare).toHaveBeenCalledWith("repo-1");
    expect(await screen.findByRole("textbox", { name: /share link/i })).toHaveValue(
      `${window.location.origin}${TOKEN_PATH}`,
    );
  });

  it("does nothing when the replacement is cancelled", async () => {
    const user = userEvent.setup();
    setup(ON);

    await user.click(screen.getByRole("button", { name: /new link/i }));
    await user.click(screen.getByRole("button", { name: /cancel/i }));

    expect(actions.regenerateShare).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /new link/i })).toBeInTheDocument();
  });

  it("turns sharing off and removes the link controls", async () => {
    actions.disableShare.mockResolvedValue({
      ok: true,
      status: { enabled: false, shared_at: null, url_path: null },
    });
    const user = userEvent.setup();
    setup(ON);

    await user.click(screen.getByRole("switch", { name: /share this repository/i }));

    await waitFor(() =>
      expect(screen.getByRole("switch", { name: /share this repository/i })).not.toBeChecked(),
    );
    expect(actions.disableShare).toHaveBeenCalledWith("repo-1");
    expect(screen.queryByRole("button", { name: /new link/i })).not.toBeInTheDocument();
  });

  it("shows the failure and stays off when turning on fails", async () => {
    actions.enableShare.mockResolvedValue({ ok: false, error: "Repository not found" });
    const user = userEvent.setup();
    setup();

    await user.click(screen.getByRole("switch", { name: /share this repository/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Repository not found");
    expect(screen.getByRole("switch", { name: /share this repository/i })).not.toBeChecked();
  });
});

describe("ShareSection privacy warning", () => {
  it("warns about a private repository even before sharing is on", async () => {
    github(404);
    setup();

    const note = await screen.findByRole("note");
    expect(note).toHaveTextContent(/this repository is private/i);
    expect(note).toHaveTextContent(/commit authors/i);
  });

  it("warns when it cannot tell whether the repository is private and sharing is on", async () => {
    github("network-error");
    setup(ON);

    expect(await screen.findByText(/could not check whether this repository is private/i)).toBeInTheDocument();
  });

  it("still says what a public repository exposes once sharing is on", async () => {
    github(200);
    setup(ON);

    expect(await screen.findByRole("note")).toHaveTextContent(/names of commit authors/i);
  });

  it("looks the repository up anonymously", async () => {
    setup();

    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("https://api.github.com/repos/acme/app");
    expect(JSON.stringify(init)).not.toMatch(/authorization|credentials/i);
  });
});
