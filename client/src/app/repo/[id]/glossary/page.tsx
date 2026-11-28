/**
 * Paginated glossary route for domain terms and symbols.
 * @module GlossaryPage
 */
import { GetGlossary } from "@/api/glossary";
import { GetRepository } from "@/api/repository";
import GlossaryView, { GLOSSARY_PAGE_SIZE } from "@/components/GlossaryView";
import { parseInitial } from "@/components/ui/GlossaryLetters";

/**
 * Server-rendered glossary page with page-based navigation.
 *
 * @param params - Route params promise resolving to the repository number.
 * @param searchParams - Query params promise carrying the page number and letter.
 * @returns Glossary search wrapper with entries and pagination controls.
 */
export default async function GlossaryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; letter?: string }>;
}) {
  const { id } = await params;
  const repo = await GetRepository(Number(id));
  const { page: pageParam, letter: letterParam } = await searchParams;
  const letter = parseInitial(letterParam);
  // Clamp to page 1 so malformed query values can't produce empty offsets.
  const currentPage = Math.max(1, Number(pageParam) || 1);
  const data = await GetGlossary(repo.id, currentPage, GLOSSARY_PAGE_SIZE, letter ?? undefined);

  return (
    <GlossaryView
      data={data}
      currentPage={currentPage}
      letter={letter}
      basePath={`/repo/${repo.repo_number}`}
      repoId={repo.id}
      repoNumber={repo.repo_number}
      github_url={repo.github_url}
      commitSha={repo.ingested_commit_sha}
      branch={repo.ingested_branch}
    />
  );
}
