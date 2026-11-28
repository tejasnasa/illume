/**
 * Searches the docs index in the browser.
 *
 * The index (`/docs/search.json`, built by `lib/docsSearch.ts`) is loaded into
 * MiniSearch. Page titles outrank headings, which outrank body text; every word
 * matches as a prefix, and words of five letters or more also forgive a typo. A
 * multi-word query first asks for sections containing every word, and only when none
 * do falls back to any word.
 * @module DocsSearchClient
 */
import MiniSearch from "minisearch";
import type { SearchEntry } from "@/lib/docsSearch";

/** A run of snippet or heading text, marked when it matched the query. */
export type Part = { text: string; match: boolean };

/** One result: a section, with its heading and an excerpt around the match. */
export type Hit = {
  href: string;
  heading: Part[];
  snippet: Part[];
};

/** The results for one page, in the order the page first ranked. */
export type HitGroup = {
  page: string;
  group: string;
  hits: Hit[];
};

/** The most sections shown for one query. */
const MAX_RESULTS = 20;
/** The most sections shown for one page, so one long page cannot fill the list. */
const MAX_PER_PAGE = 4;
/** How much text an excerpt shows, in characters. */
const SNIPPET_LENGTH = 170;
/** How much of that comes before the first match. */
const SNIPPET_LEAD = 50;

/**
 * Loads the entries into a search index.
 *
 * @param entries - The index as the server built it.
 * @returns A MiniSearch instance ready for {@link searchDocs}.
 */
export function createSearchIndex(
  entries: SearchEntry[],
): MiniSearch<SearchEntry> {
  const index = new MiniSearch<SearchEntry>({
    idField: "href",
    fields: ["page", "heading", "text"],
    storeFields: ["href", "page", "group", "heading", "text"],
    searchOptions: {
      boost: { page: 3, heading: 2 },
      prefix: true,
      fuzzy: (term) => (term.length >= 5 ? 0.2 : false),
    },
  });
  index.addAll(entries);
  return index;
}

/** Escapes a string for use inside a regular expression. */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Splits text into matched and unmatched runs.
 *
 * @param text - The text to mark.
 * @param pattern - Matches the query's terms, or `null` to mark nothing.
 * @returns The runs, in order; joined they equal `text`.
 */
export function markMatches(text: string, pattern: RegExp | null): Part[] {
  if (!pattern || !text) return text ? [{ text, match: false }] : [];
  const parts: Part[] = [];
  let last = 0;
  for (const found of text.matchAll(pattern)) {
    const at = found.index ?? 0;
    if (found[0].length === 0) continue;
    if (at > last) parts.push({ text: text.slice(last, at), match: false });
    parts.push({ text: found[0], match: true });
    last = at + found[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), match: false });
  return parts;
}

/**
 * Cuts an excerpt of `text` around the first match, on word boundaries.
 *
 * @param text - A section's plain text.
 * @param pattern - Matches the query's terms.
 * @returns The excerpt, with an ellipsis on any side that was cut.
 */
export function excerpt(text: string, pattern: RegExp | null): string {
  if (text.length <= SNIPPET_LENGTH) return text;
  const first = pattern ? text.search(pattern) : -1;
  let start = first <= SNIPPET_LEAD ? 0 : first - SNIPPET_LEAD;
  if (start > 0) {
    const space = text.indexOf(" ", start);
    start = space === -1 || space > first ? start : space + 1;
  }
  let end = Math.min(text.length, start + SNIPPET_LENGTH);
  if (end < text.length) {
    const space = text.lastIndexOf(" ", end);
    if (space > start) end = space;
  }
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

/**
 * Searches the index and groups the results by page.
 *
 * @param index - From {@link createSearchIndex}.
 * @param query - What the reader typed.
 * @returns Groups in the order their best section ranked; empty for a blank query.
 */
export function searchDocs(
  index: MiniSearch<SearchEntry>,
  query: string,
): HitGroup[] {
  const q = query.trim();
  if (!q) return [];
  let results = index.search(q, { combineWith: "AND" });
  if (results.length === 0) results = index.search(q, { combineWith: "OR" });

  const groups = new Map<string, HitGroup>();
  let shown = 0;
  for (const result of results) {
    if (shown >= MAX_RESULTS) break;
    const entry = result as unknown as SearchEntry & { terms: string[] };
    const group = groups.get(entry.page) ?? {
      page: entry.page,
      group: entry.group,
      hits: [],
    };
    if (group.hits.length >= MAX_PER_PAGE) continue;
    const terms = [
      ...new Set([...entry.terms, ...q.toLowerCase().split(/\s+/)]),
    ]
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp);
    const pattern = terms.length
      ? new RegExp(`\\b(?:${terms.join("|")})`, "gi")
      : null;
    group.hits.push({
      href: entry.href,
      heading: markMatches(entry.heading, pattern),
      snippet: markMatches(
        excerpt(entry.text, pattern && new RegExp(pattern.source, "i")),
        pattern,
      ),
    });
    groups.set(entry.page, group);
    shown += 1;
  }
  return [...groups.values()];
}
