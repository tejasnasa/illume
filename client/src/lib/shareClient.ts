/**
 * Browser-side loaders for a shared view's explorer.
 *
 * The explorer asks for one file's symbols and ownership as the visitor moves
 * through the tree. These go straight to the public share routes, without
 * credentials, so a visitor's own session (if they have one) plays no part.
 * @module ShareClient
 */
import type { ExplorerLoaders } from "@/components/ExplorerClient";
import type { FileOwnership } from "@/components/ui/FileDetailCard";
import type { FileDetail } from "@/types/explorer";
import type Ownership from "@/types/ownership";

/**
 * The browser-facing API base for one shared repository.
 *
 * @param key - The share link's token.
 * @returns The URL prefix the share routes live under.
 */
export function sharePublicBase(key: string): string {
  return `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/v1/share/${encodeURIComponent(key)}`;
}

/**
 * GETs a share route from the browser.
 *
 * @param url - The full route URL.
 * @returns The parsed body.
 * @throws Error when the response is not OK.
 */
async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: "omit", cache: "no-store" });
  if (!res.ok) throw new Error(`Share request failed: ${res.status}`);
  return (await res.json()) as T;
}

/** Explorer loaders that read from the public share routes. */
export const SHARE_LOADERS: ExplorerLoaders = {
  fileDetail: (key, path) =>
    getJson<FileDetail>(`${sharePublicBase(key)}/file?path=${encodeURIComponent(path)}`),
  ownership: async (key, path): Promise<FileOwnership | null> => {
    const body = await getJson<Ownership>(
      `${sharePublicBase(key)}/ownership?page=1&page_size=1&file_path=${encodeURIComponent(path)}`,
    );
    return body.files?.[0] ?? null;
  },
};
