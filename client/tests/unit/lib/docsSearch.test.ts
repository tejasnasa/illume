import GithubSlugger from "github-slugger";
import { describe, expect, it } from "vitest";

import {
  INDEX_SLUG,
  listDocSlugs,
  readDoc,
  stripInlineMarkdown,
} from "@/lib/docs";
import { buildSearchIndex, sectionsOf } from "@/lib/docsSearch";
import {
  createSearchIndex,
  excerpt,
  markMatches,
  searchDocs,
} from "@/lib/docsSearchClient";

/** Every heading id `rehype-slug` gives a doc. */
function headingIds(content: string): Set<string> {
  const slugger = new GithubSlugger();
  return new Set(
    content
      .replace(/```[\s\S]*?```/g, "")
      .split("\n")
      .map((line) => /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line)?.[1])
      .filter((text): text is string => text !== undefined)
      .map((text) => slugger.slug(stripInlineMarkdown(text))),
  );
}

const SAMPLE = [
  "# Sync",
  "",
  "Keeps a repository current.",
  "",
  "## The lease",
  "",
  "A sync takes a **lease** so a deploy cannot tear it.",
  "",
  "```python",
  "secret_code_word = 1",
  "```",
  "",
  "### Expiry",
  "",
  "| Column | Meaning |",
  "| ------ | ------- |",
  "| `sync_lease_expires_at` | when it lapses |",
  "",
  "#### A detail",
  "",
  "- folded into its parent",
  "",
  "## The lease",
  "",
  "> Same heading twice.",
].join("\n");

describe("sectionsOf", () => {
  const entries = sectionsOf("pipeline/sync", "Sync", "The pipeline", SAMPLE);

  it("cuts a doc at its h2 and h3 headings, keeping the intro", () => {
    expect(entries.map((e) => e.heading)).toEqual([
      "Sync",
      "The lease",
      "Expiry",
      "The lease",
    ]);
    expect(entries[0]).toMatchObject({
      href: "/docs/pipeline/sync",
      text: "Keeps a repository current.",
      page: "Sync",
      group: "The pipeline",
    });
  });

  it("links each section to the id rehype-slug gives its heading", () => {
    expect(entries.map((e) => e.href)).toEqual([
      "/docs/pipeline/sync",
      "/docs/pipeline/sync#the-lease",
      "/docs/pipeline/sync#expiry",
      "/docs/pipeline/sync#the-lease-1",
    ]);
    expect(new Set(entries.map((e) => e.href)).size).toBe(entries.length);
  });

  it("leaves code out and flattens Markdown, tables and deeper headings", () => {
    const all = entries.map((e) => e.text).join(" ");
    expect(all).not.toContain("secret_code_word");
    expect(entries[1]?.text).toBe(
      "A sync takes a lease so a deploy cannot tear it.",
    );
    expect(entries[2]?.text).toBe(
      "Column Meaning sync_lease_expires_at when it lapses A detail folded into its parent",
    );
    expect(entries[3]?.text).toBe("Same heading twice.");
  });

  it("serves the overview at /docs", () => {
    expect(
      sectionsOf(INDEX_SLUG, "Overview", "", "# Docs\n\nHello.")[0]?.href,
    ).toBe("/docs");
  });
});

describe("buildSearchIndex", () => {
  const index = buildSearchIndex();

  it("covers every doc and the overview", () => {
    const pages = new Set(index.map((e) => e.href.split("#")[0]));
    expect(pages).toContain("/docs");
    for (const slug of listDocSlugs()) expect(pages).toContain(`/docs/${slug}`);
  });

  it("gives every section a unique link", () => {
    expect(new Set(index.map((e) => e.href)).size).toBe(index.length);
  });

  it("links every result to a heading that exists on its page", () => {
    for (const entry of index) {
      const [page, hash] = entry.href.split("#");
      if (!hash) continue;
      const slug = page === "/docs" ? INDEX_SLUG : page!.slice("/docs/".length);
      const doc = readDoc(slug);
      expect(doc, entry.href).not.toBeNull();
      expect(headingIds(doc!.content), entry.href).toContain(hash);
    }
  });

  it("stays small enough to fetch on first search", () => {
    expect(JSON.stringify(index).length).toBeLessThan(1_500_000);
  });
});

describe("searchDocs", () => {
  const index = createSearchIndex([
    ...sectionsOf("pipeline/sync", "Sync", "The pipeline", SAMPLE),
    {
      href: "/docs/a#b",
      page: "Embeddings",
      group: "Search and chat",
      heading: "How chunks are built",
      text: "Each symbol becomes a chunk. A sync rebuilds them.",
    },
    ...Array.from({ length: 6 }, (_, i) => ({
      href: `/docs/long#s${i}`,
      page: "Long page",
      group: "More",
      heading: `Part ${i}`,
      text: "widget widget widget",
    })),
  ]);

  it("ranks a title match above a body match", () => {
    const groups = searchDocs(index, "sync");
    expect(groups[0]?.page).toBe("Sync");
    expect(groups.map((g) => g.page)).toContain("Embeddings");
  });

  it("matches prefixes and forgives a typo in a longer word", () => {
    expect(searchDocs(index, "embed")[0]?.page).toBe("Embeddings");
    expect(searchDocs(index, "leasr").length).toBeGreaterThan(0);
  });

  it("does not forgive typos in short words, where they match other words", () => {
    expect(
      searchDocs(index, "leas").flatMap((g) => g.hits).length,
    ).toBeGreaterThan(0);
    expect(searchDocs(index, "lese")).toEqual([]);
  });

  it("wants every word, and falls back to any word when nothing has them all", () => {
    const both = searchDocs(index, "symbol chunk").flatMap((g) => g.hits);
    expect(both).toHaveLength(1);
    const either = searchDocs(index, "symbol deploy").flatMap((g) => g.hits);
    expect(either.length).toBeGreaterThanOrEqual(2);
  });

  it("caps how many sections one page contributes", () => {
    expect(searchDocs(index, "widget")[0]?.hits).toHaveLength(4);
  });

  it("highlights the matched words in the heading and the excerpt", () => {
    const hit = searchDocs(index, "lease")[0]?.hits[0];
    expect(hit?.heading.filter((p) => p.match).map((p) => p.text)).toEqual([
      "lease",
    ]);
    expect(hit?.snippet.some((p) => p.match && /lease/i.test(p.text))).toBe(
      true,
    );
  });

  it("returns nothing for a blank query", () => {
    expect(searchDocs(index, "   ")).toEqual([]);
  });
});

describe("markMatches and excerpt", () => {
  it("splits text into runs that join back to the original", () => {
    const parts = markMatches("Sync the sync", /\bsync/gi);
    expect(parts.map((p) => p.text).join("")).toBe("Sync the sync");
    expect(parts.filter((p) => p.match)).toHaveLength(2);
  });

  it("cuts long text around the first match, on word boundaries", () => {
    const text = `${"lorem ".repeat(60)}needle ${"ipsum ".repeat(60)}`.trim();
    const cut = excerpt(text, /\bneedle/i);
    expect(cut).toContain("needle");
    expect(cut.startsWith("…lorem")).toBe(true);
    expect(cut.endsWith("ipsum…")).toBe(true);
  });

  it("keeps short text whole", () => {
    expect(excerpt("short text", /\btext/i)).toBe("short text");
  });
});
