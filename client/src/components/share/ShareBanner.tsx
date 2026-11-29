/**
 * The notices that tell a visitor this is a read-only shared view: a strip
 * under the header, and a compact panel for pages that fill the screen.
 * @module ShareBanner
 */
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Sections that fill the viewport below the header. A strip above them would
 * push their bottom edge off screen, so they carry their own notice instead.
 */
const FULL_HEIGHT_SECTIONS = ["/graph", "/chat"];

/**
 * Whether a shared path is one of the full-height sections.
 *
 * @param path The current pathname.
 * @returns True for the graph and chat pages.
 */
export function isFullHeightSharePath(path: string | null): boolean {
  return (
    !!path && FULL_HEIGHT_SECTIONS.some((section) => path.endsWith(section))
  );
}

/**
 * Renders the read-only strip under the header, except on the full-height
 * sections, which place their own notice inside their fixed layout.
 *
 * @returns The banner, or nothing on a full-height section.
 */
export default function ShareBanner() {
  const path = usePathname();
  if (isFullHeightSharePath(path)) return null;
  return <ReadOnlyStrip />;
}

/**
 * The read-only strip with a way to sign up.
 *
 * @returns The strip.
 */
export function ReadOnlyStrip() {
  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b border-(--accent)/30 bg-(--accent)/8 px-4 py-2.5 text-center font-pixel text-xs tracking-[0.06em] text-zinc-300 uppercase print:hidden"
    >
      <span className="text-(--accent)">Read-only shared view</span>
      <Link
        href="/login"
        className="text-(--foreground) underline-offset-4 hover:underline"
      >
        Sign up to analyse your own repositories{" "}
        <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}

/**
 * The same notice as a small panel, for laying over a page that fills the
 * screen rather than pushing it down.
 *
 * @returns The panel.
 */
export function ReadOnlyPanel() {
  return (
    <div
      role="note"
      className="flex flex-col gap-1 rounded-sm border border-(--accent)/30 bg-(--card)/90 px-3.5 py-2.5 font-pixel text-[11px] tracking-[0.06em] uppercase backdrop-blur-sm print:hidden"
    >
      <span className="text-(--accent)">Read-only shared view</span>
      <Link
        href="/login"
        className="text-zinc-300 underline-offset-4 hover:underline"
      >
        Sign up to analyse your own <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
