"use client";

import { useCallback, useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { EMPTY_SEARCH, readSearch, searchHref, type Search } from "@/lib/search";

/** The search in the address bar. `change` adds a step to the browser history, so
 *  Back undoes it. `replace` doesn't, for typing. */
export function useSearch() {
  const params = useSearchParams();
  const isSearchPage = usePathname() === "/search";
  const search = useMemo(() => (isSearchPage ? readSearch(params) : EMPTY_SEARCH), [isSearchPage, params]);

  const change = useCallback((changes: Partial<Search>) =>
    window.history.pushState(null, "", searchHref({ ...readNow(), ...changes })), []);
  const replace = useCallback((changes: Partial<Search>) =>
    window.history.replaceState(null, "", searchHref({ ...readNow(), ...changes })), []);
  return { search, isSearchPage, change, replace };
}

const readNow = () => readSearch(new URLSearchParams(window.location.search));
