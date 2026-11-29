/**
 * Header of a shared, read-only repository: its name and its sections. Chat is
 * listed but switched off, since it needs an account; there are no settings or
 * re-analysis here.
 * @module ShareNavbar
 */
"use client";

import { splitRepoName } from "@/utils/repoName";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "../ui/Logo";

/** The sections a shared view offers, in the owner's order. */
const SECTIONS = [
  { slug: "", label: "Overview" },
  { slug: "chat", label: "Chat" },
  { slug: "graph", label: "Graph" },
  { slug: "explorer", label: "Explorer" },
  { slug: "glossary", label: "Glossary" },
] as const;

/**
 * Shows the shared repository's identity and navigation to its sections.
 *
 * @param token - The share link's token, which every section path starts with.
 * @param githubUrl - The repository's GitHub URL, for the label.
 * @param name - The repository's name, used when the URL does not parse.
 * @returns Sticky header with the active section underlined.
 */
export default function ShareNavbar({
  token,
  githubUrl,
  name: fallbackName,
}: {
  token: string;
  githubUrl: string;
  name: string;
}) {
  const path = usePathname();
  const base = `/share/${encodeURIComponent(token)}`;
  const { owner, name } = splitRepoName(githubUrl, fallbackName);
  const linkClass = "shrink-0 pt-5.25 pb-4.75 transition-colors duration-200";

  return (
    <nav
      aria-label="Shared repository"
      className="sticky top-0 z-40 border-b border-(--border) bg-(--background)/85 backdrop-blur-md print:hidden"
    >
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3.5">
          <Link href="/" aria-label="Illume home" className="shrink-0">
            <Logo />
          </Link>
          <span aria-hidden="true" className="text-zinc-700">
            /
          </span>
          <Link
            href={base}
            className="truncate font-pixel text-base text-zinc-300 hover:text-(--foreground)"
          >
            {owner && (
              <span className="text-(--subtle-foreground)">{owner}/</span>
            )}
            {name}
          </Link>
        </div>

        <div className="hidden min-w-0 items-center gap-6 overflow-x-auto font-pixel text-[13px] tracking-[0.06em] uppercase [scrollbar-width:none] md:flex">
          {SECTIONS.map(({ slug, label }) => {
            const href = slug ? `${base}/${slug}` : base;
            const current = path === href;
            return (
              <Link
                key={label}
                href={href}
                aria-current={current ? "page" : undefined}
                className={`${linkClass} ${
                  current
                    ? "text-(--foreground) shadow-[inset_0_-2px_0_var(--accent)]"
                    : "text-(--muted-foreground) hover:text-(--foreground)"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </div>
      </div>
      <div className="flex h-10 gap-5 overflow-x-auto border-t border-(--border) px-4 font-pixel text-xs tracking-[0.06em] uppercase [scrollbar-width:none] md:hidden">
        {SECTIONS.map(({ slug, label }) => {
          const href = slug ? `${base}/${slug}` : base;
          const current = path === href;
          return (
            <Link
              key={label}
              href={href}
              aria-current={current ? "page" : undefined}
              className={`flex shrink-0 items-center ${
                current
                  ? "text-(--foreground) shadow-[inset_0_-2px_0_var(--accent)]"
                  : "text-(--muted-foreground)"
              }`}
            >
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
