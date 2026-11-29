import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import OwnerChatLoading from "@/app/repo/[id]/chat/loading";
import OwnerExplorerLoading from "@/app/repo/[id]/explorer/loading";
import OwnerGlossaryLoading from "@/app/repo/[id]/glossary/loading";
import OwnerGraphLoading from "@/app/repo/[id]/graph/loading";
import OwnerOverviewLoading from "@/app/repo/[id]/loading";
import SharedChatLoading from "@/app/share/[token]/chat/loading";
import SharedExplorerLoading from "@/app/share/[token]/explorer/loading";
import SharedGlossaryLoading from "@/app/share/[token]/glossary/loading";
import SharedGraphLoading from "@/app/share/[token]/graph/loading";
import SharedOverviewLoading from "@/app/share/[token]/loading";
import ShareLoading from "@/app/share/loading";

describe("shared loading states", () => {
  it.each([
    ["overview", SharedOverviewLoading, OwnerOverviewLoading],
    ["chat", SharedChatLoading, OwnerChatLoading],
    ["graph", SharedGraphLoading, OwnerGraphLoading],
    ["explorer", SharedExplorerLoading, OwnerExplorerLoading],
    ["glossary", SharedGlossaryLoading, OwnerGlossaryLoading],
  ])("the %s page reuses the owner's skeleton", (_name, shared, owner) => {
    expect(shared).toBe(owner);
    const { container } = render(<>{shared()}</>);
    expect(container.firstChild).not.toBeNull();
  });

  it("covers the shared layout with a header and the overview skeleton", () => {
    const { container } = render(<ShareLoading />);

    const root = container.firstElementChild!;
    expect(root).toHaveAttribute("aria-busy", "true");
    expect(root.querySelectorAll("[aria-busy='true']").length).toBeGreaterThan(
      0,
    );
  });
});
