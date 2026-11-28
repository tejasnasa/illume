import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import FileDetailCard from "@/components/ui/FileDetailCard";
import type { FileNode } from "@/types/explorer";

vi.mock("@/components/ui/NeighbourhoodGraph", () => ({ default: () => <div /> }));

const FILE: FileNode = {
  id: "f1",
  label: "util.py",
  path: "src/util.py",
  language: "python",
  criticality: "safe",
  loc: 10,
  fan_in: 1,
  fan_out: 1,
  group: "src",
  kind: "file",
};

function card(extra: Record<string, unknown> = {}) {
  return render(
    <FileDetailCard
      file={FILE}
      ownershipData={null}
      isLoading={false}
      detail={null}
      isLoadingDetail={false}
      githubUrl="https://github.com/acme/app"
      annotation={null}
      readingPosition={null}
      importers={[]}
      imports={[]}
      onSelectPath={() => {}}
      {...extra}
    />,
  );
}

describe("FileDetailCard in the owner's view", () => {
  it("links to the chat and the graph under the repository number", () => {
    card({ repoNumber: 7 });

    expect(screen.getByRole("link", { name: /ask about this file/i }).getAttribute("href")).toMatch(
      /^\/repo\/7\/chat\?q=/,
    );
    expect(screen.getByRole("link", { name: "Graph" })).toHaveAttribute("href", "/repo/7/graph");
  });
});

describe("FileDetailCard in a shared view", () => {
  it("has no chat link and points at the shared graph", () => {
    card({ basePath: "/share/tok", readOnly: true });

    expect(screen.queryByRole("link", { name: /ask about this file/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Graph" })).toHaveAttribute("href", "/share/tok/graph");
    expect(screen.getByRole("link", { name: /open 3d/i })).toHaveAttribute("href", "/share/tok/graph");
  });
});
