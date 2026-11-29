/**
 * Chat page of a shared repository, switched off: the chat's layout with a
 * note that chat needs an account.
 * @module SharedChatPage
 */
import { getSharedGuide, getSharedRepository } from "@/api/share";
import SharedChat from "@/components/share/SharedChat";
import ShareNotice, { noticeKindFor } from "@/components/share/ShareNotice";
import { buildSuggestions } from "@/lib/agent/suggestions";
import { notFound } from "next/navigation";

/**
 * Server-rendered chat page of a shared repository. It never calls a model:
 * the starter questions come from the stored guide, and only as examples.
 *
 * @param params - Route params promise resolving to the share token.
 * @returns The disabled chat, or a notice when the repository cannot be shown.
 */
export default async function SharedChatPage({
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
  const guide = await getSharedGuide(token);
  const criticalFile = guide.ok
    ? (guide.data.critical_files?.[0]?.file_path ?? null)
    : null;

  return (
    <SharedChat
      repoName={repo.data.name}
      suggestions={buildSuggestions({
        name: repo.data.name,
        entryPoints: null,
        criticalFile,
      })}
    />
  );
}
