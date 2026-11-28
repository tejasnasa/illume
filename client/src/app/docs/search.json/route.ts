/**
 * Serves the docs search index as JSON at `/docs/search.json`. Built once at build
 * time, like the docs pages themselves; the search dialog fetches it the first time it
 * opens.
 * @module DocsSearchIndexRoute
 */
import { buildSearchIndex } from "@/lib/docsSearch";

export const dynamic = "force-static";

/**
 * Returns every section of every doc.
 *
 * @returns The index as a JSON array.
 */
export function GET() {
  return Response.json(buildSearchIndex());
}
