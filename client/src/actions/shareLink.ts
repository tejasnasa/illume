/**
 * Server actions for a repository's read-only share link.
 *
 * Failures come back as values, because Next.js hides the message of a thrown
 * error in production.
 * @module ShareLinkActions
 */

"use server";

import type { ShareStatus } from "@/types/share";
import { cookies } from "next/headers";

/** A share action's outcome: the new status, or why it failed. */
export type ShareActionResult =
  | { ok: true; status: ShareStatus }
  | { ok: false; error: string };

/**
 * Sends one request to the owner's share routes.
 *
 * @param repoId - The repository's id.
 * @param method - HTTP verb.
 * @param suffix - Path below `/share`, such as `/regenerate`.
 * @param fallback - Message used when the backend gives none.
 * @returns The status the backend returned, or the failure.
 */
async function call(
  repoId: string,
  method: "GET" | "PUT" | "POST" | "DELETE",
  suffix: string,
  fallback: string,
): Promise<ShareActionResult> {
  const cookieStore = await cookies();
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/v1/repository/${repoId}/share${suffix}`,
      {
        method,
        headers: { Cookie: cookieStore.toString() },
        cache: "no-store",
      },
    );
    if (res.status === 204) return { ok: true, status: { enabled: false, shared_at: null, url_path: null } };
    if (!res.ok) {
      let detail = fallback;
      try {
        const err = await res.json();
        if (typeof err.detail === "string") detail = err.detail;
      } catch {
        // Not JSON; keep the generic message.
      }
      return { ok: false, error: detail };
    }
    return { ok: true, status: (await res.json()) as ShareStatus };
  } catch {
    return { ok: false, error: fallback };
  }
}

/**
 * Reads whether the repository is shared.
 *
 * @param repoId - The repository's id.
 * @returns The status; never carries the link.
 */
export async function getShareStatus(repoId: string): Promise<ShareActionResult> {
  return call(repoId, "GET", "", "Failed to load the sharing status");
}

/**
 * Turns sharing on.
 *
 * @param repoId - The repository's id.
 * @returns The status, with the link's path when this call minted it.
 */
export async function enableShare(repoId: string): Promise<ShareActionResult> {
  return call(repoId, "PUT", "", "Failed to turn sharing on");
}

/**
 * Replaces the link; the old one stops working at once.
 *
 * @param repoId - The repository's id.
 * @returns The status, with the new link's path.
 */
export async function regenerateShare(repoId: string): Promise<ShareActionResult> {
  return call(repoId, "POST", "/regenerate", "Failed to create a new link");
}

/**
 * Turns sharing off.
 *
 * @param repoId - The repository's id.
 * @returns The status, now disabled.
 */
export async function disableShare(repoId: string): Promise<ShareActionResult> {
  return call(repoId, "DELETE", "", "Failed to turn sharing off");
}
