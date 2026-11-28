import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DocsSearch,
  resetSearchIndexCache,
} from "@/components/docs/DocsSearch";
import type { SearchEntry } from "@/lib/docsSearch";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const ENTRIES: SearchEntry[] = [
  {
    href: "/docs/pipeline/sync#the-lease",
    page: "Sync",
    group: "The pipeline",
    heading: "The lease",
    text: "A sync takes a lease so a deploy cannot tear it.",
  },
  {
    href: "/docs/pipeline/sync#expiry",
    page: "Sync",
    group: "The pipeline",
    heading: "Expiry",
    text: "The lease lapses after a while.",
  },
];

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  router.push.mockReset();
  resetSearchIndexCache();
  fetchMock = vi.fn(async () => Response.json(ENTRIES));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("DocsSearch", () => {
  it("opens from the button and searches headings and text", async () => {
    const user = userEvent.setup();
    render(<DocsSearch />);

    await user.click(screen.getByRole("button", { name: /search the docs/i }));
    const input = screen.getByRole("combobox", { name: "Search the docs" });
    expect(input).toHaveFocus();
    await user.type(input, "lease");

    const options = await screen.findAllByRole("option");
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveTextContent("The lease");
    expect(screen.getByText("The pipeline / Sync")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/docs/search.json");
  });

  it("opens with Ctrl K and with /, but not when / is typed into a field", async () => {
    const user = userEvent.setup();
    render(
      <>
        <input aria-label="elsewhere" />
        <DocsSearch />
      </>,
    );

    await user.click(screen.getByLabelText("elsewhere"));
    await user.keyboard("/");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    (document.activeElement as HTMLElement).blur();
    await user.keyboard("/");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("moves through results with the arrows and opens one with Enter", async () => {
    const user = userEvent.setup();
    render(<DocsSearch />);

    await user.click(screen.getByRole("button", { name: /search the docs/i }));
    await user.type(screen.getByRole("combobox"), "lease");
    await screen.findAllByRole("option");

    await user.keyboard("{ArrowDown}");
    expect(screen.getAllByRole("option")[1]).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await user.keyboard("{ArrowDown}");
    expect(screen.getAllByRole("option")[0]).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await user.keyboard("{ArrowUp}{Enter}");

    expect(router.push).toHaveBeenCalledWith("/docs/pipeline/sync#expiry");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens a result on click", async () => {
    const user = userEvent.setup();
    render(<DocsSearch />);

    await user.click(screen.getByRole("button", { name: /search the docs/i }));
    await user.type(screen.getByRole("combobox"), "lease");
    await user.click((await screen.findAllByRole("option"))[0]!);

    expect(router.push).toHaveBeenCalledWith("/docs/pipeline/sync#the-lease");
  });

  it("closes on Escape and returns focus to the button", async () => {
    const user = userEvent.setup();
    render(<DocsSearch />);
    const button = screen.getByRole("button", { name: /search the docs/i });

    await user.click(button);
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it("says when nothing matches", async () => {
    const user = userEvent.setup();
    render(<DocsSearch />);

    await user.click(screen.getByRole("button", { name: /search the docs/i }));
    await screen.findByText(/search every page/i);
    await user.type(screen.getByRole("combobox"), "zzzz");

    expect(screen.getByRole("status")).toHaveTextContent(
      "Nothing matches “zzzz”.",
    );
  });

  it("offers a retry when the index fails to load", async () => {
    let down = true;
    fetchMock.mockImplementation(async () =>
      down ? new Response("nope", { status: 500 }) : Response.json(ENTRIES),
    );
    const user = userEvent.setup();
    render(<DocsSearch />);

    await user.click(screen.getByRole("button", { name: /search the docs/i }));
    const retry = await screen.findByRole("button", { name: "Try again" });
    down = false;
    await user.click(retry);

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        /search every page/i,
      ),
    );
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});
