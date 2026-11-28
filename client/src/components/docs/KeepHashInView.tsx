/**
 * Keeps the heading a docs URL points at (`/docs/x#heading`) in view while the page
 * settles.
 *
 * The browser jumps to the heading as soon as it exists, but Mermaid diagrams render
 * after that, each replacing its source text with a drawing of a different height, so
 * the heading drifts away from the top. For a few seconds after a page or hash change
 * this re-aligns the heading whenever the page's height changes, and stops for good
 * the moment the reader scrolls, clicks or presses a key.
 * @module KeepHashInView
 */
"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** How long after a navigation the heading is held in place. */
export const SETTLE_MS = 4000;

const READER_INPUT = ["wheel", "touchmove", "keydown", "pointerdown"] as const;

/** Scrolls so the hash's target sits where a jump to it would put it. */
function align() {
  const id = decodeURIComponent(window.location.hash.slice(1));
  const target = id ? document.getElementById(id) : null;
  if (!target) return;
  const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
  const offset = target.getBoundingClientRect().top - margin;
  if (Math.abs(offset) > 1) {
    window.scrollTo({ top: window.scrollY + offset, behavior: "instant" });
  }
}

/**
 * Holds the linked heading in view; renders nothing.
 *
 * @returns `null`.
 */
export function KeepHashInView() {
  const pathname = usePathname();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(align);

    const stop = () => {
      clearTimeout(timer);
      observer?.disconnect();
    };
    const start = () => {
      stop();
      if (!window.location.hash) return;
      align();
      observer?.observe(document.body);
      timer = setTimeout(stop, SETTLE_MS);
    };

    start();
    window.addEventListener("hashchange", start);
    for (const type of READER_INPUT) {
      window.addEventListener(type, stop, { passive: true });
    }
    return () => {
      stop();
      window.removeEventListener("hashchange", start);
      for (const type of READER_INPUT) window.removeEventListener(type, stop);
    };
  }, [pathname]);

  return null;
}
