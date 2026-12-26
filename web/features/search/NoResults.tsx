"use client";

import Link from "next/link";
import { GenieMark } from "@/components/brand/GenieLogo";
import { Button } from "@/components/ui/Button";
import { countInWords, countResults, removals, type Removal } from "./results";
import { EMPTY_SEARCH, type Search, type Tab } from "@/lib/search";
import { useLoad } from "@/lib/use-load";
import { useGeniePanel } from "@/state/genie-panel";

interface NoResultsProps {
  search: Search;
  otherCount: number | undefined;
  onChange: (changes: Partial<Search>) => void;
}
type Advice = { best: Removal & { count: number } } | { best: null; isSure: boolean };

/** Tries the search again without each filter and keeps the one that brings the most. */
async function findAdvice(search: Search): Promise<Advice> {
  const options = removals(search);
  const counts = await Promise.allSettled(options.map(({ changes }) => countResults({ ...search, ...changes })));
  let best: (Removal & { count: number }) | null = null;
  counts.forEach((result, index) => {
    if (result.status === "fulfilled" && result.value > (best?.count ?? 0)) best = { ...options[index]!, count: result.value };
  });
  return best ? { best } : { best: null, isSure: counts.every(({ status }) => status === "fulfilled") };
}

const nameOf = (tab: Tab) => (tab === "dishes" ? "dishes" : "restaurants");

function questionFor(search: Search): string {
  const filters = removals(search).map(({ label }) => label);
  return `Find me ${search.q || "something to eat"}${filters.length ? `. ${filters.join(", ")}` : ""}`;
}

export function NoResults({ search, otherCount, onChange }: NoResultsProps) {
  const { open } = useGeniePanel();
  const { data: advice } = useLoad(JSON.stringify(search), () => findAdvice(search));
  const { tab, q } = search;
  const other: Tab = tab === "dishes" ? "restaurants" : "dishes";
  const filterCount = removals(search).length;
  const hasFilters = filterCount > 0;
  const theseFilters = filterCount === 1 ? "this filter" : "these filters";

  return (
    <div className="grid justify-items-start gap-4 py-2">
      <div role="status" className="grid gap-2">
        <h2 className="text-xl wrap-any">No {nameOf(tab)} match{q && ` “${q}”`}{hasFilters && (q ? ` with ${theseFilters}` : ` ${theseFilters}`)}</h2>
        {hasFilters && <p>{adviceText(advice, tab)}</p>}
        {!hasFilters && q && <p>Check the spelling, or try a shorter word.</p>}
      </div>
      <div className="flex flex-wrap gap-3">
        {advice?.best && <Button onClick={() => onChange(advice.best.changes)}>Remove {advice.best.label}</Button>}
        {otherCount ? <Button onClick={() => onChange({ tab: other })}>See {countInWords(other, otherCount)}</Button> : null}
        {(!hasFilters || advice?.best === null) && <Button onClick={() => onChange({ ...EMPTY_SEARCH, tab })}>Clear the search</Button>}
        {(!hasFilters || advice) && <Button onClick={() => open(questionFor(search))}><GenieMark className="-ml-1 size-6" />Ask Genie instead</Button>}
      </div>
      {tab === "dishes" && (
        <p className="text-soft">
          Dishes that clash with your diet or allergies are always left out.{" "}
          <Link href="/profile" className="inline-flex min-h-11 items-center underline underline-offset-4">Check your profile</Link>
        </p>
      )}
    </div>
  );
}

function adviceText(advice: Advice | undefined, tab: Tab): string {
  if (!advice) return "Checking which filter to remove.";
  if (advice.best) return `Remove ${advice.best.label} to see ${countInWords(tab, advice.best.count)}.`;
  return advice.isSure ? "Removing any single filter doesn't help." : "We couldn't check which filter to remove.";
}
