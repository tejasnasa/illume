/**
 * Repository overview: the architecture brief, the repository at a glance,
 * where to start reading, what is risky to change, and who to ask.
 * @module RepositoryPage
 */
import { GetGuide, GetGuideStats, GetRecentActivity } from "@/api/guide";
import { GetRepository } from "@/api/repository";
import IngestFlow from "@/components/IngestFlow";
import RepoOverview from "@/components/RepoOverview";
import { syncView } from "@/utils/repoStatus";
import { cookies } from "next/headers";

/**
 * Server-rendered overview when ready; the live ingest view otherwise.
 *
 * Each panel is left out when its data is missing, so a repository whose
 * guide or stats failed to load shows what it has rather than empty cards.
 *
 * @param params - Route params promise resolving to the repository number.
 * @returns Repository overview, or the live ingest view.
 */
export default async function Repository({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const repo = await GetRepository(Number(id));

  // While indexing there is nothing to summarise yet, so the whole page
  // becomes the live progress view.
  if (repo.status !== "ready") {
    const cookieStore = await cookies();
    const token = cookieStore.get("access_token")?.value || "";
    return (
      <IngestFlow
        repoId={repo.id}
        token={token}
        repoLabel={repo.github_url.split("github.com/")[1]}
        branch={repo.ingested_branch}
        commitSha={repo.ingested_commit_sha}
        status={repo.status}
      />
    );
  }

  // The panels are extras: a failed call leaves its panel out rather than
  // failing the page.
  const [guide, stats, activity] = await Promise.all([
    GetGuide(repo.id).catch(() => null),
    GetGuideStats(repo.id).catch(() => null),
    GetRecentActivity(repo.id).catch(() => null),
  ]);

  return (
    <RepoOverview
      repo={repo}
      guide={guide}
      stats={stats}
      activity={activity}
      basePath={`/repo/${repo.repo_number}`}
      sync={syncView(repo)}
    />
  );
}
