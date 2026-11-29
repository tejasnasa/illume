import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { GraphTile } from "@/components/OverviewGraphTiles";
import type Graph from "@/types/graph";

const drawn = vi.hoisted(() => ({ graph: null as Graph | null }));
const repo = vi.hoisted(() => ({ graph: null as Graph | null }));

vi.mock("@/components/PixelGraph", () => ({
  default: ({ source }: { source: Graph }) => {
    drawn.graph = source;
    return <div data-testid="pixel-graph" />;
  },
}));
vi.mock("@/components/RepoGraphContext", () => ({
  useRepoGraph: () => repo.graph,
}));

/** A graph of `count` files where file i imports file i - 1. */
function chain(count: number): Graph {
  const nodes = Array.from({ length: count }, (_, i) => ({
    id: `f${i}`,
    group: "src",
    criticality: "safe",
    criticality_score: 0,
    fan_in: i,
    fan_out: 1,
  }));
  const links = nodes
    .slice(1)
    .map((n, i) => ({ source: n.id, target: `f${i}` }));
  return {
    nodes,
    links,
    metadata: { total_nodes: count, total_edges: links.length, clusters: 1 },
  } as unknown as Graph;
}

describe("GraphTile", () => {
  it("draws the graph with the cards' pixel renderer and states its full size", () => {
    repo.graph = chain(10);

    render(<GraphTile basePath="/repo/7" />);

    expect(screen.getByTestId("pixel-graph")).toBeInTheDocument();
    expect(screen.getByText(/10 files · 9 edges/i)).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/repo/7/graph");
  });

  it("condenses a large graph to its 120 busiest files and their links", () => {
    repo.graph = chain(500);

    render(<GraphTile basePath="/share/tok" />);

    const kept = new Set(drawn.graph!.nodes.map((n) => n.id));
    expect(kept.size).toBe(120);
    expect(kept.has("f499")).toBe(true);
    expect(kept.has("f0")).toBe(false);
    for (const link of drawn.graph!.links) {
      expect(kept.has(link.source as string)).toBe(true);
      expect(kept.has(link.target as string)).toBe(true);
    }
    expect(screen.getByText(/500 files/i)).toBeInTheDocument();
  });

  it("renders nothing without a graph", () => {
    repo.graph = null;

    const { container } = render(<GraphTile basePath="/repo/7" />);

    expect(container).toBeEmptyDOMElement();
  });
});
