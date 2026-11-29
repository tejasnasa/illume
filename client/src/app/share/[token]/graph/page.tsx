/**
 * Shared dependency graph with file/symbol granularity, read-only.
 * @module SharedGraphPage
 */
import {
  getSharedGraph,
  getSharedGuide,
  getSharedRepository,
} from "@/api/share";
import GraphClient from "@/components/GraphClient";
import { ReadOnlyPanel } from "@/components/share/ShareBanner";
import ShareNotice, { noticeKindFor } from "@/components/share/ShareNotice";
import { notFound } from "next/navigation";

/**
 * Server-rendered graph page of a shared repository.
 *
 * @param params - Route params promise resolving to the share token.
 * @param searchParams - Query params promise carrying the graph level.
 * @returns The graph view, or a notice when the repository cannot be shown.
 */
export default async function SharedGraphPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ level?: string | string[] }>;
}) {
  const { token } = await params;
  const { level } = await searchParams;
  const currentLevel = level === "symbol" ? "symbol" : "file";

  const repo = await getSharedRepository(token);
  if (!repo.ok) {
    if (repo.status === 404) notFound();
    return <ShareNotice kind={noticeKindFor(repo.status)} />;
  }
  const [graph, guide] = await Promise.all([
    getSharedGraph(token, currentLevel),
    getSharedGuide(token),
  ]);
  if (!graph.ok) return <ShareNotice kind={noticeKindFor(graph.status)} />;

  return (
    <GraphClient
      graphData={graph.data}
      currentLevel={currentLevel}
      repoId={token}
      basePath={`/share/${encodeURIComponent(token)}`}
      readOnly
      notice={<ReadOnlyPanel />}
      github_url={repo.data.github_url}
      commitSha={repo.data.ingested_commit_sha}
      branch={repo.data.ingested_branch}
      guide={guide.ok ? guide.data : null}
    />
  );
}
