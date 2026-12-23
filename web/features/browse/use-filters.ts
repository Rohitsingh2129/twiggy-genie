"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { RestaurantFilters } from "@/lib/api";
import { CUISINES } from "@/lib/types";

const TYPING_PAUSE_MS = 300;

/** Anyone can edit the address, so only values we understand are used. */
function readFilters(params: URLSearchParams): RestaurantFilters {
  const number = (name: string) => Number(params.get(name)) || undefined;
  return {
    q: params.get("q")?.trim() || undefined,
    cuisine: CUISINES.find((cuisine) => cuisine === params.get("cuisine")),
    veg: params.get("veg") === "true" || undefined,
    max_price: number("max_price"),
    min_rating: number("min_rating"),
    max_eta: number("max_eta"),
  };
}

/** The address with some filters changed. An empty value removes the filter. */
function addressWith(changes: RestaurantFilters): string {
  const params = new URLSearchParams(window.location.search);
  for (const [name, value] of Object.entries(changes)) {
    if (value) params.set(name, String(value));
    else params.delete(name);
  }
  return params.size ? `?${params}` : window.location.pathname;
}

/** Filters live in the address, so back, reload and sharing a link all work.
 *  Next.js notices history.pushState and updates useSearchParams. */
export function useFilters() {
  const filters = readFilters(useSearchParams());
  const [text, setText] = useState(filters.q ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    // Back and forward change the address, so copy its words into the box.
    const copyFromAddress = () => setText(new URLSearchParams(window.location.search).get("q") ?? "");
    window.addEventListener("popstate", copyFromAddress);
    return () => {
      window.removeEventListener("popstate", copyFromAddress);
      clearTimeout(timer.current);
    };
  }, []);

  const change = useCallback((changes: RestaurantFilters) => window.history.pushState(null, "", addressWith(changes)), []);

  /** Typing replaces the address, so back doesn't step through each letter. */
  const type = useCallback((next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => window.history.replaceState(null, "", addressWith({ q: next.trim() })), TYPING_PAUSE_MS);
  }, []);

  const clearFilters = useCallback(() => change({ cuisine: undefined, veg: undefined, max_price: undefined, min_rating: undefined, max_eta: undefined }), [change]);
  const clearAll = useCallback(() => {
    clearTimeout(timer.current);
    setText("");
    window.history.pushState(null, "", window.location.pathname);
  }, []);

  return { filters, text, type, change, clearFilters, clearAll };
}
