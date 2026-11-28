/**
 * Shared overview: the architecture brief, the repository at a glance, where
 * to start reading and what is risky to change, read-only.
 * @module SharedOverviewPage
 */
import {
  getSharedActivity,
  getSharedGuide,
  getSharedRepository,
  getSharedStats,
} from "@/api/share";
import RepoOverview from "@/components/RepoOverview";
import ShareNotice, { noticeKindFor } from "@/components/share/ShareNotice";
import { notFound } from "next/navigation";

/**
 * Server-rendered overview of a shared repository.
 *
 * Each panel is left out when its data is missing, so a failed call shows
 * what loaded rather than failing the page.
 *
 * @param params - Route params promise resolving to the share token.
 * @returns The overview, or a notice when the repository cannot be shown.
 */
export default async function SharedOverviewPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const repo = await getSharedRepository(token);
  if (!repo.ok) {
    if (repo.status === 404) notFound();
    return <ShareNotice kind={noticeKindFor(repo.status)} />;
  }

  const [guide, stats, activity] = await Promise.all([
    getSharedGuide(token),
    getSharedStats(token),
    getSharedActivity(token),
  ]);

  return (
    <RepoOverview
      repo={repo.data}
      guide={guide.ok ? guide.data : null}
      stats={stats.ok ? stats.data : null}
      activity={activity.ok ? activity.data : null}
      basePath={`/share/${encodeURIComponent(token)}`}
    />
  );
}
