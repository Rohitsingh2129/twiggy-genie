"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/Button";
import { ChoiceChip } from "@/components/ui/ChoiceChip";
import { Icon } from "@/components/ui/Icon";
import { FLAGS, FLAG_LABEL, type Flag, type Search } from "@/lib/search";
import { CUISINES, type Cuisine } from "@/lib/types";

const listOf = new Intl.ListFormat("en-IN");

export function FilterBar({ search, onChange }: { search: Search; onChange: (changes: Partial<Search>) => void }) {
  const { cuisine, flags } = search;
  const group = useRef<HTMLFieldSetElement>(null);
  const cuisineBox = useRef<HTMLSelectElement>(null);
  const toggle = (flag: Flag) => onChange({ flags: flags.includes(flag) ? flags.filter((it) => it !== flag) : [...flags, flag] });

  // These two buttons disappear when used, so the focus has to go somewhere.
  const removeCuisine = () => { onChange({ cuisine: null }); cuisineBox.current?.focus(); };
  const clear = () => { onChange({ cuisine: null, flags: [] }); group.current?.focus(); };

  return (
    <div className="mt-4 grid gap-2">
      <fieldset ref={group} tabIndex={-1} className="flex min-w-0 flex-wrap items-center gap-2">
        <legend className="sr-only">Filters</legend>
        {FLAGS.map((flag) => (
          <ChoiceChip key={flag} type="checkbox" label={FLAG_LABEL[flag]} checked={flags.includes(flag)} onChange={() => toggle(flag)} />
        ))}
        <div className="flex">
          <select ref={cuisineBox} aria-label="Cuisine" value={cuisine ?? ""} onChange={(event) => onChange({ cuisine: (event.target.value || null) as Cuisine | null })}
            className={`min-h-11 rounded-sm border px-3 ${cuisine ? "rounded-r-none border-aubergine font-semibold" : "border-edge"} bg-ticket`}>
            <option value="">Any cuisine</option>
            {CUISINES.map((it) => <option key={it}>{it}</option>)}
          </select>
          {cuisine && (
            <button type="button" onClick={removeCuisine} aria-label={`Remove ${cuisine}`} className="flex size-11 items-center justify-center rounded-r-sm bg-aubergine text-white">
              <Icon name="close" className="size-4" />
            </button>
          )}
        </div>
        {(cuisine || flags.length > 0) && <Button look="quiet" onClick={clear} className="px-2!">Clear all</Button>}
      </fieldset>
      {notesOn(search).map((note) => <p key={note} className="text-[0.9375rem] text-aubergine-soft">{note}</p>)}
    </div>
  );
}

/** Where a filter does something other than its short label suggests. */
function notesOn({ tab, flags }: Search): string[] {
  if (tab === "dishes") return flags.includes("open") ? ["Dishes always come from open restaurants, so Open now changes nothing here."] : [];
  const onePerMenu = flags.filter((flag) => flag === "jain" || flag === "cheap" || flag === "mild").map((flag) => FLAG_LABEL[flag]);
  return [
    ...(flags.includes("veg") ? ["Veg shows restaurants where at least 80% of the dishes are veg."] : []),
    ...(onePerMenu.length ? [`${listOf.format(onePerMenu)}: the restaurant has at least one such dish, not only those.`] : []),
  ];
}
