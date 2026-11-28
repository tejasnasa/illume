/**
 * Shared glossary: paginated domain terms and symbols, read-only.
 * @module SharedGlossaryPage
 */
import { getSharedGlossary, getSharedRepository } from "@/api/share";
import GlossaryView, { GLOSSARY_PAGE_SIZE } from "@/components/GlossaryView";
import ShareNotice, { noticeKindFor } from "@/components/share/ShareNotice";
import { parseInitial } from "@/components/ui/GlossaryLetters";
import { sharePublicBase } from "@/lib/shareClient";
import { notFound } from "next/navigation";

/**
 * Server-rendered glossary of a shared repository.
 *
 * @param params - Route params promise resolving to the share token.
 * @param searchParams - Query params promise carrying the page number and letter.
 * @returns The glossary, or a notice when the repository cannot be shown.
 */
export default async function SharedGlossaryPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ page?: string; letter?: string }>;
}) {
  const { token } = await params;
  const { page: pageParam, letter: letterParam } = await searchParams;
  const repo = await getSharedRepository(token);
  if (!repo.ok) {
    if (repo.status === 404) notFound();
    return <ShareNotice kind={noticeKindFor(repo.status)} />;
  }

  const letter = parseInitial(letterParam);
  const currentPage = Math.max(1, Number(pageParam) || 1);
  const data = await getSharedGlossary(
    token,
    currentPage,
    GLOSSARY_PAGE_SIZE,
    letter ?? undefined,
  );
  if (!data.ok) return <ShareNotice kind={noticeKindFor(data.status)} />;

  return (
    <GlossaryView
      data={data.data}
      currentPage={currentPage}
      letter={letter}
      basePath={`/share/${encodeURIComponent(token)}`}
      repoId={token}
      apiBase={sharePublicBase(token)}
      readOnly
      github_url={repo.data.github_url}
      commitSha={repo.data.ingested_commit_sha}
      branch={repo.data.ingested_branch}
    />
  );
}
