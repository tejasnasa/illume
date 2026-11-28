/**
 * Shared file explorer: the tree, reading order and per-file facts, read-only.
 * Nothing here fetches file contents; the GitHub link opens the source.
 * @module SharedExplorerPage
 */
import {
  getSharedGraph,
  getSharedGuide,
  getSharedRepository,
} from "@/api/share";
import ExplorerClient from "@/components/ExplorerClient";
import ShareNotice, { noticeKindFor } from "@/components/share/ShareNotice";
import { notFound } from "next/navigation";

/**
 * Server-rendered explorer of a shared repository.
 *
 * @param params - Route params promise resolving to the share token.
 * @param searchParams - Query promise; `file` names the file to open.
 * @returns The explorer, or a notice when the repository cannot be shown.
 */
export default async function SharedExplorerPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ file?: string | string[] }>;
}) {
  const { token } = await params;
  const { file } = await searchParams;
  const repo = await getSharedRepository(token);
  if (!repo.ok) {
    if (repo.status === 404) notFound();
    return <ShareNotice kind={noticeKindFor(repo.status)} />;
  }

  const [graph, guide] = await Promise.all([
    getSharedGraph(token, "file"),
    getSharedGuide(token),
  ]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-8 pb-16 sm:px-6">
      {!graph.ok ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-md border border-red-500/25 bg-red-500/5 p-5 text-sm text-red-300"
        >
          <span aria-hidden="true" className="font-pixel text-red-400">
            !
          </span>
          <p className="m-0">Failed to load file explorer data.</p>
        </div>
      ) : (
        <ExplorerClient
          graphData={graph.data}
          github_url={repo.data.github_url}
          repoId={token}
          basePath={`/share/${encodeURIComponent(token)}`}
          readOnly
          source="share"
          guide={guide.ok ? guide.data : null}
          commitSha={repo.data.ingested_commit_sha}
          branch={repo.data.ingested_branch}
          initialPath={typeof file === "string" ? file : null}
        />
      )}
    </div>
  );
}
