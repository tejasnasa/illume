/**
 * Fetches from the public share routes, for server components.
 *
 * No cookie is forwarded: a shared view is the same for everyone, and the
 * link, not a session, is what grants it. The visitor's address is passed on
 * so the API's per-client rate limit counts the visitor rather than this
 * server.
 * @module ShareApi
 */
import type Graph from "@/types/graph";
import type Glossary from "@/types/glossary";
import type Guide from "@/types/guide";
import type { ActivityItem, Stats } from "@/types/guide";
import type { SharedRepository } from "@/types/share";
import { headers } from "next/headers";
import { cache } from "react";

/** A fetched value, or the HTTP status that stopped it (0 when unreachable). */
export type ShareResult<T> = { ok: true; data: T } | { ok: false; status: number };

/**
 * The API's base URL for one shared repository.
 *
 * @param key - The share link's token.
 * @returns The URL prefix the share routes live under.
 */
export function shareApiBase(key: string): string {
  return `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/v1/share/${encodeURIComponent(key)}`;
}

/**
 * GETs one share route.
 *
 * @param key - The share link's token.
 * @param suffix - The route below the token, with any query string.
 * @returns The parsed body, or the failing status.
 */
async function shareGet<T>(key: string, suffix = ""): Promise<ShareResult<T>> {
  try {
    const forwarded = (await headers()).get("x-forwarded-for");
    const res = await fetch(`${shareApiBase(key)}${suffix}`, {
      headers: forwarded ? { "x-forwarded-for": forwarded } : {},
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, status: 0 };
  }
}

/** The shared repository's public summary. Cached per request, so a layout and its page share one call. */
export const getSharedRepository = cache((key: string) => shareGet<SharedRepository>(key));

/** The reading order, risks and architecture brief. */
export const getSharedGuide = cache((key: string) => shareGet<Guide>(key, "/guide"));

/** File, language and contributor totals. */
export const getSharedStats = (key: string) => shareGet<Stats>(key, "/stats");

/**
 * The latest merged pull requests and commits.
 *
 * @param key - The share link's token.
 * @param limit - The most items to return.
 * @returns The items, newest first.
 */
export async function getSharedActivity(
  key: string,
  limit = 6,
): Promise<ShareResult<ActivityItem[]>> {
  const res = await shareGet<{ items: ActivityItem[] }>(key, `/activity?limit=${limit}`);
  return res.ok ? { ok: true, data: res.data.items } : res;
}

/**
 * The dependency graph.
 *
 * @param key - The share link's token.
 * @param level - File or symbol granularity.
 * @returns The same payload the owner's graph route returns.
 */
export const getSharedGraph = cache((key: string, level: "file" | "symbol") =>
  shareGet<Graph>(key, `/graph?level=${level}`),
);

/**
 * One page of the glossary.
 *
 * @param key - The share link's token.
 * @param page - 1-indexed page number.
 * @param pageSize - Entries per page.
 * @param letter - Optional initial filter.
 * @returns The page, with the initials on offer.
 */
export const getSharedGlossary = (key: string, page: number, pageSize: number, letter?: string) =>
  shareGet<Glossary>(
    key,
    `/glossary?page=${page}&page_size=${pageSize}${letter ? `&letter=${encodeURIComponent(letter)}` : ""}`,
  );
