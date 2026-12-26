"use client";

import { Icon } from "@/components/ui/Icon";
import { useGeniePanel } from "@/state/genie-panel";

const STARTERS = [
  "Something filling under ₹300, not too spicy",
  "Dinner for two under ₹700",
  "Something light that arrives within 30 minutes",
];

export function AskGenieCard() {
  const { open } = useGeniePanel();
  return (
    <section aria-labelledby="ask-genie" className="mt-8 rounded-sm border border-rule bg-ticket p-4">
      <h2 id="ask-genie" className="text-xl">Can&apos;t decide? Ask Genie</h2>
      <p className="mt-1">Pick a start and finish it in your own words.</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {STARTERS.map((starter) => (
          <li key={starter}>
            <button type="button" onClick={() => open(starter)} className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-edge px-3 py-2 text-left leading-tight hover:border-aubergine">
              <Icon name="chat" className="size-4" />{starter}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
