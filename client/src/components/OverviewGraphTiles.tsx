/**
 * Overview tiles drawn from the repository's file graph: the risk spread and
 * a still picture of the graph.
 * @module OverviewGraphTiles
 */
"use client";

import PixelGraph from "@/components/PixelGraph";
import { useRepoGraph } from "@/components/RepoGraphContext";
import type Graph from "@/types/graph";
import Link from "next/link";
import { useMemo } from "react";

const RISK = [
  { key: "critical", label: "Critical", color: "#ef4444" },
  { key: "caution", label: "Caution", color: "#facc15" },
  { key: "safe", label: "Safe", color: "#22c55e" },
] as const;

type RiskKey = (typeof RISK)[number]["key"];

/**
 * Buckets a stored criticality into one of the three risk levels.
 *
 * Anything other than `critical` or `caution` counts as safe, matching how the
 * graph colours nodes.
 *
 * @param value The node's criticality column.
 * @returns The bucket.
 */
function riskOf(value: string | null | undefined): RiskKey {
  const v = (value ?? "").toLowerCase().trim();
  return v === "critical" || v === "caution" ? v : "safe";
}

/**
 * The header tile: how many files fall in each risk level, linking to the graph.
 *
 * Renders nothing until the layout has the graph, so a failed graph fetch
 * leaves the header without the tile rather than showing zeros.
 *
 * @param basePath Where the repository's pages live, for the graph link.
 * @returns The tile, or null.
 */
export function RiskSpread({ basePath }: { basePath: string }) {
  const graph = useRepoGraph();
  const counts = useMemo(() => {
    const c: Record<RiskKey, number> = { critical: 0, caution: 0, safe: 0 };
    for (const node of graph?.nodes ?? []) c[riskOf(node.criticality)]++;
    return c;
  }, [graph]);

  if (!graph || graph.nodes.length === 0) return null;
  const total = graph.nodes.length;
  const summary = RISK.map(
    (r) => `${counts[r.key]} ${r.label.toLowerCase()}`,
  ).join(", ");

  return (
    <Link
      href={`${basePath}/graph`}
      aria-label={`Risk spread across ${total} files: ${summary}. Open the graph.`}
      className="ghost flex w-full flex-col gap-2.5 rounded-sm border border-(--border) bg-(--card) px-4 py-3.5 text-(--muted-foreground) sm:w-115"
    >
      <span className="flex justify-between font-pixel text-[11px] tracking-[0.12em] uppercase">
        <span>Risk spread · {total.toLocaleString()} files</span>
        <span className="text-(--subtle-foreground)">Graph →</span>
      </span>
      <span aria-hidden="true" className="flex h-2.5 gap-0.5">
        {RISK.map(
          (r) =>
            counts[r.key] > 0 && (
              <span
                key={r.key}
                className="min-w-1.5"
                style={{ flex: `${counts[r.key]} 1 0`, background: r.color }}
              />
            ),
        )}
      </span>
      <span className="flex flex-wrap gap-x-4 gap-y-1.5 font-pixel text-xs text-zinc-300 uppercase">
        {RISK.map((r) => (
          <span key={r.key} className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5" style={{ background: r.color }} />
            {counts[r.key].toLocaleString()} {r.label}
          </span>
        ))}
      </span>
    </Link>
  );
}

// The repository cards draw the same number of files, from the thumbnail route.
const THUMB_FILES = 120;

/**
 * Condenses the graph to its busiest files and the links between them, the
 * same shape the repository cards draw, so a large repository stays legible.
 *
 * @param graph The file graph.
 * @returns A graph of at most {@link THUMB_FILES} files.
 */
function condense(graph: Graph): Graph {
  const nodes = [...graph.nodes]
    .sort((a, b) => b.fan_in + b.fan_out - (a.fan_in + a.fan_out))
    .slice(0, THUMB_FILES);
  const kept = new Set(nodes.map((n) => n.id));
  // The 3D renderer swaps link endpoints for node objects in place, so accept both.
  const endpoint = (end: unknown) =>
    typeof end === "object" && end !== null
      ? (end as { id: string }).id
      : (end as string);
  const links = graph.links
    .filter((l) => kept.has(endpoint(l.source)) && kept.has(endpoint(l.target)))
    .map((l) => ({
      ...l,
      source: endpoint(l.source),
      target: endpoint(l.target),
    }));
  return { ...graph, nodes, links };
}

/**
 * The dependency-graph tile: a still pixel frame of the repository's busiest
 * files, drawn the way the repository cards draw theirs, and the graph's size.
 *
 * @param basePath Where the repository's pages live, for the graph link.
 * @returns The tile, or null when there is no graph.
 */
export function GraphTile({
  basePath,
  className = "",
}: {
  basePath: string;
  className?: string;
}) {
  const graph = useRepoGraph();
  const drawn = useMemo(() => (graph ? condense(graph) : null), [graph]);
  if (!graph || !drawn || graph.nodes.length === 0) return null;

  return (
    <Link
      href={`${basePath}/graph`}
      className={`panel group flex flex-col overflow-hidden text-(--foreground) hover:border-(--border-strong) ${className}`}
    >
      <div className="relative h-52.5 bg-[#060608]">
        <PixelGraph
          source={drawn}
          still
          cell={3}
          hubLabels={false}
          focusLabel={false}
          spreadX={0.4}
          spreadY={0.42}
          lightRadius={0.45}
        />
        <span className="absolute top-3.5 left-4 font-pixel text-xs tracking-[0.12em] text-(--muted-foreground) uppercase">
          Dependency graph
        </span>
      </div>
      <div className="flex items-center justify-between border-t border-white/8 px-4.5 py-3.5 font-pixel text-xs tracking-[0.06em] text-(--muted-foreground) uppercase">
        <span>
          {graph.metadata.total_nodes.toLocaleString()} files ·{" "}
          {graph.metadata.total_edges.toLocaleString()} edges
        </span>
        <span className="text-(--accent)">Open 3D →</span>
      </div>
    </Link>
  );
}
