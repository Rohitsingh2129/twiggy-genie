"use client";

import { useRef, type KeyboardEvent } from "react";
import { TABS, type Tab } from "@/lib/search";
import { shortCount } from "./results";

export const PANEL_ID = "search-results";
export const tabId = (tab: Tab) => `search-tab-${tab}`;
const LABEL: Record<Tab, string> = { dishes: "Dishes", restaurants: "Restaurants" };

/** Arrow keys move between the tabs and Enter opens one. Opening on arrow would
 *  add a step to the browser history for every key. */
export function ResultTabs({ active, counts, onOpen }: { active: Tab; counts: Record<Tab, number | undefined>; onOpen: (tab: Tab) => void }) {
  const buttons = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});

  const move = (event: KeyboardEvent, from: number) => {
    const to = { ArrowRight: from + 1, ArrowLeft: from - 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    buttons.current[TABS[(to + TABS.length) % TABS.length]!]?.focus();
  };

  return (
    <div role="tablist" aria-label="Results" className="mt-6 flex border-b border-edge">
      {TABS.map((tab, index) => {
        const count = counts[tab];
        return (
          <button key={tab} ref={(button) => { buttons.current[tab] = button; }} type="button" role="tab" id={tabId(tab)}
            aria-selected={tab === active} aria-controls={PANEL_ID} tabIndex={tab === active ? 0 : -1}
            onClick={() => tab !== active && onOpen(tab)} onKeyDown={(event) => move(event, index)}
            className="min-h-12 flex-1 border-b-4 border-transparent px-4 tabular hover:border-rule aria-selected:border-aubergine aria-selected:font-bold @2xl:min-w-44 @2xl:flex-none">
            {LABEL[tab]}{count !== undefined && ` (${shortCount(tab, count)})`}
          </button>
        );
      })}
    </div>
  );
}
