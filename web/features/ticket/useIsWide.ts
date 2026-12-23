"use client";

import { useSyncExternalStore } from "react";

const WIDE = "(min-width: 64rem)"; // Tailwind's lg

function subscribe(onChange: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** True on desktop, false on phones, null while the server renders.
 *  Only one of the panel and the sheet prints the ticket, so nothing is
 *  announced, timed or focused twice. */
export function useIsWide(): boolean | null {
  return useSyncExternalStore<boolean | null>(subscribe, () => window.matchMedia(WIDE).matches, () => null);
}
