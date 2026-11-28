/**
 * The strip that tells a visitor this is a read-only shared view.
 * @module ShareBanner
 */
import Link from "next/link";

/**
 * Renders the read-only notice with a way to sign up.
 *
 * @returns The banner.
 */
export default function ShareBanner() {
  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b border-(--accent)/30 bg-(--accent)/8 px-4 py-2.5 text-center font-pixel text-xs tracking-[0.06em] text-zinc-300 uppercase print:hidden"
    >
      <span className="text-(--accent)">Read-only shared view</span>
      <Link href="/login" className="text-(--foreground) underline-offset-4 hover:underline">
        Sign up to analyse your own repositories <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
