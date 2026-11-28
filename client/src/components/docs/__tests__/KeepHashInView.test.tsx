import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { KeepHashInView } from "@/components/docs/KeepHashInView";

vi.mock("next/navigation", () => ({
  usePathname: () => "/docs/pipeline/sync",
}));

let scrollTo: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const heading = document.createElement("h2");
  heading.id = "the-lease";
  heading.style.scrollMarginTop = "80px";
  heading.getBoundingClientRect = () => ({ top: 500 }) as DOMRect;
  document.body.append(heading);
});

afterEach(() => {
  scrollTo.mockRestore();
  document.getElementById("the-lease")?.remove();
  window.history.replaceState(null, "", "/");
});

describe("KeepHashInView", () => {
  it("scrolls the linked heading to just below the navbar", () => {
    window.history.replaceState(null, "", "/docs/pipeline/sync#the-lease");
    render(<KeepHashInView />);

    expect(scrollTo).toHaveBeenCalledWith({
      top: window.scrollY + 420,
      behavior: "instant",
    });
  });

  it("leaves the page alone when the URL has no heading", () => {
    window.history.replaceState(null, "", "/docs/pipeline/sync");
    render(<KeepHashInView />);

    expect(scrollTo).not.toHaveBeenCalled();
  });
});
