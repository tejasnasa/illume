/**
 * The Share section of repository settings: a read-only link anyone can open
 * without an account.
 * @module ShareSection
 */
"use client";

import { disableShare, enableShare, regenerateShare } from "@/actions/shareLink";
import type { ShareActionResult } from "@/actions/shareLink";
import type { ShareStatus } from "@/types/share";
import { splitRepoName } from "@/utils/repoName";
import { useEffect, useState } from "react";
import Button from "./ui/Button";
import { SettingsRow } from "./ui/SettingsSection";
import Switch from "./ui/Switch";

/** What is known about the repository's visibility on GitHub. */
type Visibility = "checking" | "public" | "private" | "unknown";

/**
 * Asks GitHub, without credentials, whether the repository is public.
 *
 * An anonymous request sees a public repository and gets a 404 for a private
 * one, so a 404 means private (or gone). Anything else, including a rate limit
 * or no network, is "unknown", which the section treats as a reason to warn.
 *
 * @param owner - The repository owner.
 * @param name - The repository name.
 * @returns The visibility.
 */
async function lookupVisibility(owner: string, name: string): Promise<Visibility> {
  try {
    const res = await fetch(`https://api.github.com/repos/${owner}/${name}`, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
    });
    if (res.status === 200) return "public";
    if (res.status === 404) return "private";
    return "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * Turns a link path into the absolute address a visitor would open.
 *
 * @param path - The site-relative path, `/share/<token>`.
 * @returns The full address on this site.
 */
function absoluteLink(path: string): string {
  return `${window.location.origin}${path}`;
}

/**
 * Controls for the repository's share link.
 *
 * The link is shown only in the response that mints it, because the server
 * keeps just a digest. It is held in this component's state for as long as the
 * page stays open; after that the owner can replace it with a new one.
 *
 * @param repoId - The repository's id.
 * @param githubUrl - Its GitHub URL, to look up whether it is private.
 * @param initialStatus - Whether sharing was on when the page loaded.
 * @returns The section's rows.
 */
export default function ShareSection({
  repoId,
  githubUrl,
  initialStatus,
}: {
  repoId: string;
  githubUrl: string;
  initialStatus: ShareStatus;
}) {
  const [enabled, setEnabled] = useState(initialStatus.enabled);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmingNew, setConfirmingNew] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { owner, name } = splitRepoName(githubUrl, "");
  const parseable = Boolean(owner && name);
  const [looked, setLooked] = useState<Visibility>("checking");
  // A URL that does not parse cannot be looked up, which is the same as not knowing.
  const visibility: Visibility = parseable ? looked : "unknown";

  useEffect(() => {
    if (!owner || !name) return;
    let live = true;
    lookupVisibility(owner, name).then((value) => {
      if (live) setLooked(value);
    });
    return () => {
      live = false;
    };
  }, [owner, name]);

  /**
   * Runs one share action and applies its outcome.
   *
   * @param action - The server action to run.
   */
  const run = async (action: () => Promise<ShareActionResult>) => {
    setBusy(true);
    setError(null);
    setCopied(false);
    const result = await action();
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setEnabled(result.status.enabled);
    setLink(result.status.url_path ? absoluteLink(result.status.url_path) : null);
    setConfirmingNew(false);
  };

  /** Copies the link to the clipboard and says so for a moment. */
  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy. Select the link and copy it by hand.");
    }
  };

  const warning =
    visibility === "private"
      ? "This repository is private. Anyone with the link can see its analysis: file paths, symbol names, the glossary, the architecture brief and commit authors. Share it only with people you would show the code's structure to."
      : visibility === "unknown"
        ? "We could not check whether this repository is private. If it is, anyone with the link can see its analysis: file paths, symbol names, the glossary, the architecture brief and commit authors."
        : "Anyone with the link can see this analysis, including file paths, symbols, the glossary and the names of commit authors. Chat stays private to you.";

  return (
    <>
      <SettingsRow
        title="Share a read-only link"
        description="Anyone with the link can browse the overview, graph, explorer and glossary without an account. They cannot chat, change anything or see your account."
        action={
          <Switch
            label={enabled ? "On" : "Off"}
            checked={enabled}
            disabled={busy}
            aria-label="Share this repository"
            onChange={(e) => run(e.target.checked ? () => enableShare(repoId) : () => disableShare(repoId))}
          />
        }
      >
        {enabled && (
          <div className="flex flex-col gap-3">
            {link ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  readOnly
                  value={link}
                  aria-label="Share link"
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-w-0 grow rounded-sm border border-(--border) bg-(--background) px-3 py-2.5 font-pixel text-xs text-zinc-300"
                />
                <Button size="sm" variant="ghost" onClick={copy}>
                  {copied ? "Copied" : "Copy link"}
                </Button>
              </div>
            ) : (
              <p className="m-0 text-[13px] leading-normal text-(--muted-foreground)">
                The link is shown once, when it is created, and cannot be
                shown again. If you no longer have it, create a new one.
              </p>
            )}

            {confirmingNew ? (
              <div
                role="group"
                aria-label="Confirm a new link"
                className="flex flex-col gap-3 rounded-sm border border-(--border) p-3.5 text-[13px] text-(--muted-foreground)"
              >
                <p className="m-0">
                  The current link stops working immediately for everyone who
                  has it.
                </p>
                <div className="flex gap-2">
                  <Button size="sm" loading={busy} onClick={() => run(() => regenerateShare(repoId))}>
                    Create new link
                  </Button>
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmingNew(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmingNew(true)}>
                  <span aria-hidden="true">↻</span> New link
                </Button>
              </div>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="m-0 text-xs text-red-300">
            {error}
          </p>
        )}
      </SettingsRow>

      {(enabled || visibility === "private") && (
        <p
          role="note"
          className={`m-0 rounded-md border p-4 text-[13px] leading-relaxed ${
            visibility === "public"
              ? "border-(--border) text-(--muted-foreground)"
              : "border-yellow-500/30 bg-yellow-500/5 text-yellow-200"
          }`}
        >
          {warning}
        </p>
      )}
    </>
  );
}
