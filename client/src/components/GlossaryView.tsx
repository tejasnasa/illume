/**
 * The glossary as a presentational component, shared by the owner's page and
 * the read-only shared view.
 * @module GlossaryView
 */
import GlossarySearch from "@/components/GlossarySearch";
import GlossaryEntry from "@/components/ui/GlossaryEntry";
import GlossaryLetters from "@/components/ui/GlossaryLetters";
import { PAGER_BUTTON, PAGER_DISABLED } from "@/components/ui/pager";
import type Glossary from "@/types/glossary";
import Link from "next/link";

/** Entries per page; the page's data fetch must ask for the same number. */
export const GLOSSARY_PAGE_SIZE = 10;

/**
 * One page of glossary entries with the letter rail, pager and search.
 *
 * @param data The page of entries, or null when it failed to load.
 * @param currentPage The 1-indexed page shown.
 * @param letter The active initial filter, if any.
 * @param basePath Where the repository's pages live: `/repo/<n>` or `/share/<key>`.
 * @param repoId The key searches are made under.
 * @param github_url The repository URL for source links.
 * @param commitSha The ingested commit, pinned in source links.
 * @param branch The ingested branch, used when the commit is missing.
 * @param repoNumber The owner's repository number, for chat links; omit for a shared view.
 * @param apiBase Where searches go instead of the owner's route.
 * @param readOnly Drops what only the owner may use.
 * @returns The glossary.
 */
export default function GlossaryView({
  data,
  currentPage,
  letter,
  basePath,
  repoId,
  github_url,
  commitSha,
  branch,
  repoNumber,
  apiBase,
  readOnly = false,
}: {
  data: Glossary | null;
  currentPage: number;
  letter: string | null;
  basePath: string;
  repoId: string;
  github_url: string;
  commitSha?: string | null;
  branch?: string | null;
  repoNumber?: number;
  apiBase?: string;
  readOnly?: boolean;
}) {
  const PAGE_SIZE = GLOSSARY_PAGE_SIZE;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const start = (currentPage - 1) * PAGE_SIZE + 1;
  const glossaryHref = (page: number, initial: string | null) =>
    `${basePath}/glossary?page=${page}${initial ? `&letter=${encodeURIComponent(initial)}` : ""}`;
  const pageHref = (page: number) => glossaryHref(page, letter);
  const countLine = data
    ? `${data.total.toLocaleString()} ${data.total === 1 ? "term" : "terms"} from the code, explained in plain English.`
    : undefined;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-11 pb-16 sm:px-6">
      <GlossarySearch
        github_url={github_url}
        repoId={repoId}
        repoNumber={repoNumber}
        apiBase={apiBase}
        readOnly={readOnly}
        countLine={countLine}
        commitSha={commitSha}
        branch={branch}
      >
        <div className="flex flex-col gap-5">
          {data && (
            <GlossaryLetters
              active={letter}
              present={data.letters ?? []}
              hrefFor={(initial) => glossaryHref(1, initial)}
            />
          )}
          <nav
            aria-label="Glossary pages"
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <span className="font-pixel text-xs tracking-[0.08em] text-(--muted-foreground) uppercase">
              {data
                ? `Showing ${data.entries.length} of ${data.total} entries`
                : "Failed to load"}
            </span>
            <div className="flex items-center gap-2">
              {currentPage > 1 ? (
                <Link href={pageHref(currentPage - 1)} className={PAGER_BUTTON}>
                  Previous
                </Link>
              ) : (
                <span aria-disabled="true" className={PAGER_DISABLED}>
                  Previous
                </span>
              )}
              <span className="px-2 font-pixel text-xs text-(--muted-foreground)">
                Page {currentPage} of {totalPages}
              </span>
              {currentPage < totalPages ? (
                <Link href={pageHref(currentPage + 1)} className={PAGER_BUTTON}>
                  Next
                </Link>
              ) : (
                <span aria-disabled="true" className={PAGER_DISABLED}>
                  Next
                </span>
              )}
            </div>
          </nav>

          {!data ? (
            <div
              role="alert"
              className="rounded-sm border border-red-500/25 bg-red-500/5 p-5 text-sm text-red-300"
            >
              Failed to load glossary data.
            </div>
          ) : data.entries.length === 0 ? (
            <p className="m-0 rounded-md border border-dashed border-white/12 p-12 text-center font-pixel text-sm text-(--muted-foreground)">
              {letter ? (
                <>
                  No terms start with {letter === "#" ? "anything but a letter" : letter}.{" "}
                  <Link href={glossaryHref(1, null)} className="text-(--accent) hover:underline">
                    Show all
                  </Link>
                </>
              ) : (
                "No glossary entries found."
              )}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {data.entries.map((entry, idx) => (
                <GlossaryEntry
                  key={entry.id}
                  entry={entry}
                  start={start}
                  idx={idx}
                  github_url={github_url}
                  repoNumber={repoNumber}
                  commitSha={commitSha}
                  branch={branch}
                />
              ))}
            </div>
          )}
        </div>
      </GlossarySearch>
    </div>
  );
}
