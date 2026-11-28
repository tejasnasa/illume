/**
 * Builds the full-text search index for the docs site.
 *
 * Every doc is cut at its `##` and `###` headings into sections, and each section
 * becomes one entry: the page it is on, its heading, a link straight to that heading,
 * and its prose as plain text. Code blocks and diagrams are left out, because they
 * bloat the index and rarely match what a reader types.
 *
 * Reads the filesystem through {@link readDoc}, so it runs at build time only; the
 * browser fetches the result as JSON and searches it with `lib/docsSearchClient.ts`.
 * @module DocsSearch
 */
import GithubSlugger from "github-slugger";
import {
  INDEX_SLUG,
  listDocSections,
  readDoc,
  stripInlineMarkdown,
} from "@/lib/docs";

/** One searchable section of one doc. */
export type SearchEntry = {
  /**
   * Where the result goes: `/docs/<slug>#<heading-id>`, or the page alone. Unique per
   * section, so it doubles as the entry's id.
   */
  href: string;
  /** The doc's title. */
  page: string;
  /** The sidebar group the doc sits under; empty for the overview. */
  group: string;
  /** The section's heading; the page title for the text above the first heading. */
  heading: string;
  /** The section's prose as plain text. */
  text: string;
};

const FENCE = /^\s{0,3}(```+|~~~+)/;
const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
/** Headings deeper than this stay inside their parent's section. */
const SPLIT_DEPTH = 3;

/**
 * Reduces one line of Markdown to the words a reader would search for: table pipes,
 * separator rows, list and quote markers and HTML tags go, inline Markdown is
 * flattened.
 */
function plainLine(line: string): string {
  if (/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line)) return "";
  // Code spans are set aside first: identifiers such as `sync_lease_expires_at`
  // would otherwise lose their underscores to the emphasis rule.
  const code: string[] = [];
  const flat = stripInlineMarkdown(
    line
      .replace(
        /`([^`]+)`/g,
        (_, span: string) => `\u0000${code.push(span) - 1}\u0000`,
      )
      .replace(/<[^>]+>/g, " ")
      .replace(/^\s{0,3}>\s?/, "")
      .replace(/^\s*([-*+]|\d+[.)])\s+/, "")
      .replace(/\|/g, " "),
  );
  return flat.replace(
    /\u0000(\d+)\u0000/g,
    (_, i: string) => code[Number(i)] ?? "",
  );
}

/**
 * Cuts one doc into search entries.
 *
 * Heading ids come from `github-slugger` run over every heading in document order,
 * the same way `rehype-slug` names them on the page, so each `href` lands on a heading
 * that exists.
 *
 * @param slug - The doc's slug.
 * @param page - The doc's title.
 * @param group - The sidebar group it sits under.
 * @param markdown - The doc's source.
 * @returns The doc's sections; ones with neither a heading nor text are dropped.
 */
export function sectionsOf(
  slug: string,
  page: string,
  group: string,
  markdown: string,
): SearchEntry[] {
  const base = slug === INDEX_SLUG ? "/docs" : `/docs/${slug}`;
  const slugger = new GithubSlugger();
  const entries: SearchEntry[] = [];
  let current = { href: base, heading: page, words: [] as string[] };
  let inFence = false;

  const flush = () => {
    const text = current.words.join(" ").replace(/\s+/g, " ").trim();
    if (text || current.href !== base) {
      entries.push({
        href: current.href,
        page,
        group,
        heading: current.heading,
        text,
      });
    }
  };

  for (const line of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    if (FENCE.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = HEADING.exec(line);
    if (match) {
      const text = stripInlineMarkdown(match[2] ?? "");
      const id = slugger.slug(text);
      const depth = match[1]?.length ?? 1;
      if (depth >= 2 && depth <= SPLIT_DEPTH) {
        flush();
        current = { href: `${base}#${id}`, heading: text, words: [] };
      } else if (depth > SPLIT_DEPTH) {
        current.words.push(text);
      }
      continue;
    }
    const plain = plainLine(line);
    if (plain) current.words.push(plain);
  }
  flush();
  return entries;
}

/**
 * Builds the whole index: the overview first, then every doc in sidebar order.
 *
 * @returns One entry per section of every doc.
 */
export function buildSearchIndex(): SearchEntry[] {
  const docs = [
    { slug: INDEX_SLUG, group: "" },
    ...listDocSections().flatMap((section) =>
      section.docs.map((doc) => ({ slug: doc.slug, group: section.title })),
    ),
  ];
  return docs.flatMap(({ slug, group }) => {
    const doc = readDoc(slug);
    if (!doc) return [];
    const page = slug === INDEX_SLUG ? "Overview" : doc.title;
    return sectionsOf(slug, page, group, doc.content);
  });
}
