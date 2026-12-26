"use client";

import { GenieMark } from "@/components/brand/GenieLogo";
import { useGeniePanel } from "@/state/genie-panel";

const STARTERS = [
  "Something filling under ₹300, not too spicy",
  "Dinner for two under ₹700",
  "Something light that arrives within 30 minutes",
];

export function AskGenieCard() {
  const { open } = useGeniePanel();
  return (
    <section aria-labelledby="ask-genie" data-look="genie" className="mt-10 flex flex-col gap-x-6 gap-y-4 rounded-card border border-rule p-5 @2xl:flex-row @2xl:p-6">
      <GenieMark className="size-12 @2xl:size-14" />
      <div className="min-w-0">
        <h2 id="ask-genie" className="text-2xl">Can&apos;t decide? Ask Genie</h2>
        <p className="mt-1 text-soft">Pick a start and finish it in your own words.</p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {STARTERS.map((starter) => (
            <li key={starter}>
              <button type="button" onClick={() => open(starter)} className="inline-flex min-h-11 items-center rounded-sm border border-edge bg-card px-4 py-2 text-left leading-tight hover:border-link">{starter}</button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
