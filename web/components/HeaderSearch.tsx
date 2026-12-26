"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { searchHref } from "@/lib/search";
import { useSearch } from "@/state/search";
import { Icon } from "./ui/Icon";

const TYPING_PAUSE_MS = 300;

/** The one search box. On the search page results follow the typing. Elsewhere
 *  Enter opens the search page. */
export function HeaderSearch({ className = "" }: { className?: string }) {
  const { search, isSearchPage, replace } = useSearch();
  const router = useRouter();
  const [text, setText] = useState(search.q);
  const [known, setKnown] = useState(search.q);
  const [written, setWritten] = useState(search.q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // The address changed. Unless this box did it, show the address's words.
  if (search.q !== known) {
    setKnown(search.q);
    if (search.q !== written) {
      setText(search.q);
      setWritten(search.q);
    }
  }

  const write = (words: string) => {
    clearTimeout(timer.current);
    // The page may have changed since the last key was pressed.
    if (window.location.pathname !== "/search") return;
    setWritten(words.trim());
    replace({ q: words });
  };
  const type = (words: string) => {
    setText(words);
    clearTimeout(timer.current);
    if (isSearchPage) timer.current = setTimeout(() => write(words), TYPING_PAUSE_MS);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isSearchPage) write(text);
    else {
      setWritten(text.trim());
      router.push(searchHref({ q: text }));
    }
  };

  return (
    <form role="search" onSubmit={submit} className={`relative ${className}`}>
      <label htmlFor="header-search" className="sr-only">Search dishes and restaurants</label>
      <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-aubergine-soft" />
      <input id="header-search" type="search" enterKeyHint="search" maxLength={100} value={text} onChange={(event) => type(event.target.value)}
        placeholder="Search dishes and restaurants" className="min-h-11 w-full rounded-sm border border-edge bg-ticket py-2 pr-3 pl-10 placeholder:text-aubergine-soft" />
    </form>
  );
}
