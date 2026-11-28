/**
 * Full-text search over the docs: a button in the docs sidebar that opens a search
 * dialog, also opened from anywhere on a docs page with Ctrl K (⌘K on a Mac) or `/`.
 *
 * The index is fetched from `/docs/search.json` the first time the dialog opens (or
 * the button is hovered or focused), so ordinary page loads never pay for it. Results
 * link to the matching heading, grouped by page, and the list works from the keyboard
 * as a combobox: arrows move, Enter opens, Escape closes.
 * @module DocsSearch
 */
"use client";

import type { SearchEntry } from "@/lib/docsSearch";
import {
  createSearchIndex,
  searchDocs,
  type Part,
} from "@/lib/docsSearchClient";
import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import type MiniSearch from "minisearch";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";

/** Where the index is served. */
export const SEARCH_INDEX_URL = "/docs/search.json";

type IndexState =
  | { status: "idle" | "loading" | "error" }
  | { status: "ready"; index: MiniSearch<SearchEntry> };

let pending: Promise<MiniSearch<SearchEntry>> | null = null;

/**
 * Fetches and builds the index once per page load; a failed fetch is forgotten so
 * the next attempt retries.
 */
function loadIndex(): Promise<MiniSearch<SearchEntry>> {
  pending ??= fetch(SEARCH_INDEX_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json() as Promise<SearchEntry[]>;
    })
    .then(createSearchIndex)
    .catch((error: unknown) => {
      pending = null;
      throw error;
    });
  return pending;
}

/** Forgets the cached index. For tests. */
export function resetSearchIndexCache() {
  pending = null;
}

const noSubscribe = () => () => {};

/** Whether the reader is on Apple hardware, read after hydration. */
function useIsMac(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent),
    () => false,
  );
}

/** True when the key press is going into a text field. */
function typingInField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}

/** Renders text runs with the matched ones highlighted. */
function Marked({ parts }: { parts: Part[] }) {
  return (
    <>
      {parts.map((part, i) =>
        part.match ? (
          <mark
            key={i}
            className="rounded-[2px] bg-(--accent)/20 text-(--foreground)"
          >
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  );
}

/**
 * Renders the search button and, when open, the search dialog.
 *
 * @returns The search control.
 */
export function DocsSearch() {
  const router = useRouter();
  const isMac = useIsMac();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [state, setState] = useState<IndexState>({ status: "idle" });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const load = useCallback(() => {
    setState((current) =>
      current.status === "ready" ? current : { status: "loading" },
    );
    loadIndex().then(
      (index) => setState({ status: "ready", index }),
      () => setState({ status: "error" }),
    );
  }, []);

  const show = useCallback(() => {
    setOpen(true);
    load();
  }, [load]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setActive(0);
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const combo =
        (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
      const slash =
        event.key === "/" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !typingInField(event.target);
      if (combo || (slash && !open)) {
        event.preventDefault();
        if (open && combo) close();
        else show();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, show, close]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const groups = useMemo(
    () => (state.status === "ready" ? searchDocs(state.index, query) : []),
    [state, query],
  );
  const flat = useMemo(() => groups.flatMap((g) => g.hits), [groups]);
  /** Each group's first position in `flat`, for the options' ids and selection. */
  const starts = useMemo(
    () =>
      groups.reduce<number[]>(
        (acc, _, g) => [
          ...acc,
          g === 0 ? 0 : acc[g - 1]! + groups[g - 1]!.hits.length,
        ],
        [],
      ),
    [groups],
  );
  const current = Math.min(active, Math.max(flat.length - 1, 0));

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[aria-selected="true"]')
      ?.scrollIntoView?.({ block: "nearest" });
  }, [current, open]);

  const go = (href: string) => {
    close();
    router.push(href);
  };

  const onInputKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown" && flat.length) {
      event.preventDefault();
      setActive((current + 1) % flat.length);
    } else if (event.key === "ArrowUp" && flat.length) {
      event.preventDefault();
      setActive((current - 1 + flat.length) % flat.length);
    } else if (event.key === "Enter" && flat[current]) {
      event.preventDefault();
      go(flat[current].href);
    }
  };

  const listId = `${ids}-results`;
  const optionId = (i: number) => `${ids}-option-${i}`;
  const shortcut = isMac ? "⌘K" : "Ctrl K";
  const trimmed = query.trim();

  let status: React.ReactNode = null;
  if (state.status === "error") {
    status = (
      <>
        Search could not load.{" "}
        <button
          type="button"
          onClick={load}
          className="text-(--accent) underline-offset-4 hover:underline"
        >
          Try again
        </button>
      </>
    );
  } else if (state.status !== "ready") {
    status = "Loading the index…";
  } else if (!trimmed) {
    status = "Search every page, heading and paragraph of the docs.";
  } else if (flat.length === 0) {
    status = `Nothing matches “${trimmed}”.`;
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={show}
        onMouseEnter={() => void loadIndex().catch(() => {})}
        onFocus={() => void loadIndex().catch(() => {})}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-sm border border-white/10 bg-(--card) px-3 py-2.25 text-left font-pixel text-[13px] text-zinc-500 transition-colors hover:border-white/20 hover:text-zinc-300 focus-visible:border-(--accent) focus-visible:outline-none"
      >
        <MagnifyingGlassIcon aria-hidden="true" size={15} />
        <span className="grow">Search the docs</span>
        <kbd className="hidden rounded-[3px] border border-white/10 px-1.5 py-0.5 font-pixel text-[10px] tracking-[0.06em] text-zinc-500 sm:inline">
          {shortcut}
        </kbd>
      </button>

      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 flex justify-center sm:items-start sm:p-4 sm:pt-[12vh]">
            <div
              aria-hidden="true"
              onClick={close}
              className="absolute inset-0 bg-black/70 backdrop-blur-[2px]"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Search the docs"
              className="relative flex h-dvh w-full flex-col overflow-hidden border-white/10 bg-(--card) shadow-2xl sm:h-auto sm:max-h-[72vh] sm:max-w-2xl sm:rounded-md sm:border"
            >
              <div className="flex items-center gap-3 border-b border-white/10 px-4">
                <MagnifyingGlassIcon
                  aria-hidden="true"
                  size={18}
                  className="shrink-0 text-zinc-500"
                />
                <input
                  autoFocus
                  type="search"
                  role="combobox"
                  aria-label="Search the docs"
                  aria-expanded={flat.length > 0}
                  aria-controls={listId}
                  aria-autocomplete="list"
                  aria-activedescendant={
                    flat.length ? optionId(current) : undefined
                  }
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActive(0);
                  }}
                  onKeyDown={onInputKey}
                  placeholder="Search the docs"
                  autoComplete="off"
                  spellCheck={false}
                  className="h-14 min-w-0 grow bg-transparent text-[16px] text-(--foreground) outline-none placeholder:text-zinc-600 [&::-webkit-search-cancel-button]:hidden"
                />
                <button
                  type="button"
                  onClick={close}
                  aria-label="Close search"
                  className="shrink-0 rounded-sm p-1.5 text-zinc-500 hover:text-(--foreground)"
                >
                  <XIcon aria-hidden="true" size={16} />
                </button>
              </div>

              <div className="min-h-0 grow overflow-y-auto overscroll-contain custom-scrollbar">
                {status && (
                  <p
                    role="status"
                    className="m-0 px-4 py-8 text-center text-sm text-(--muted-foreground)"
                  >
                    {status}
                  </p>
                )}
                <ul
                  ref={listRef}
                  id={listId}
                  role="listbox"
                  aria-label="Results"
                  className="m-0 list-none p-2"
                  hidden={flat.length === 0}
                >
                  {groups.map((group, g) => (
                    <li key={group.page} role="presentation" className="mb-2">
                      <p
                        role="presentation"
                        className="m-0 px-2.5 pt-2 pb-1.5 font-pixel text-[10px] tracking-[0.14em] text-zinc-500 uppercase"
                      >
                        {group.group ? `${group.group} / ` : ""}
                        {group.page}
                      </p>
                      <ul role="presentation" className="m-0 list-none p-0">
                        {group.hits.map((hit, h) => {
                          const i = (starts[g] ?? 0) + h;
                          const selected = i === current;
                          return (
                            <li
                              key={hit.href}
                              id={optionId(i)}
                              role="option"
                              aria-selected={selected}
                              onMouseMove={() => {
                                if (!selected) setActive(i);
                              }}
                              onClick={() => go(hit.href)}
                              className={`cursor-pointer rounded-sm px-2.5 py-2 ${
                                selected
                                  ? "bg-(--accent)/10 shadow-[inset_2px_0_0_var(--accent)]"
                                  : ""
                              }`}
                            >
                              <span className="block text-[14px] text-(--foreground)">
                                <Marked parts={hit.heading} />
                              </span>
                              {hit.snippet.length > 0 && (
                                <span className="mt-0.5 block text-[13px] leading-snug text-(--muted-foreground)">
                                  <Marked parts={hit.snippet} />
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="hidden items-center gap-4 border-t border-white/10 px-4 py-2.5 font-pixel text-[10px] tracking-[0.08em] text-zinc-600 uppercase sm:flex">
                <span>↑ ↓ to move</span>
                <span>↵ to open</span>
                <span>Esc to close</span>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
