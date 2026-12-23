"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ChoiceChip } from "@/components/ui/ChoiceChip";
import { SelectField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import type { RestaurantFilters } from "@/lib/api";
import { rupees } from "@/lib/format";
import { CuisinePicker } from "./CuisinePicker";

interface FilterPanelProps {
  filters: RestaurantFilters;
  onChange: (changes: RestaurantFilters) => void;
  onClear: () => void;
}

/** Always open on wide screens. On phones it sits behind one button. */
export function FilterPanel({ filters, onChange, onClear }: FilterPanelProps) {
  const [isOpen, setOpen] = useState(false);
  const { cuisine, veg, max_price, min_rating, max_eta } = filters;
  const active = [cuisine, veg, max_price, min_rating, max_eta].filter(Boolean).length;

  return (
    <section aria-label="Filters" className="py-4">
      <div className="flex items-center gap-4 lg:hidden">
        <Button aria-expanded={isOpen} aria-controls="restaurant-filters" onClick={() => setOpen(!isOpen)}>
          Filters{active > 0 && `, ${active} active`}
          <Icon name="chevron" className={`size-4 ${isOpen ? "-rotate-90" : "rotate-90"}`} />
        </Button>
        {active > 0 && <Button look="quiet" className="px-0!" onClick={onClear}>Clear filters</Button>}
      </div>
      <div id="restaurant-filters" className={`${isOpen ? "grid" : "hidden"} gap-5 max-lg:pt-4 lg:grid`}>
        <CuisinePicker chosen={cuisine} onChange={(next) => onChange({ cuisine: next })} />
        <div className="grid grid-cols-2 items-end gap-3 @2xl:grid-cols-[1fr_1fr_1fr_auto]">
          <LimitSelect label="Cheapest dish" value={max_price} choices={[150, 250, 350]} describe={(price) => `Up to ${rupees(price)}`} onChange={(next) => onChange({ max_price: next })} />
          <LimitSelect label="Rating" value={min_rating} choices={[3.5, 4, 4.5]} describe={(rating) => `${rating} and above`} onChange={(next) => onChange({ min_rating: next })} />
          <LimitSelect label="Arrives within" value={max_eta} choices={[30, 35, 40]} describe={(minutes) => `${minutes} min`} onChange={(next) => onChange({ max_eta: next })} />
          <ChoiceChip type="checkbox" label="Mostly veg, 80%+" checked={veg ?? false} onChange={(event) => onChange({ veg: event.target.checked })} />
        </div>
        {active > 0 && <Button look="quiet" className="justify-self-start px-0! max-lg:hidden" onClick={onClear}>Clear filters</Button>}
      </div>
    </section>
  );
}

interface LimitSelectProps {
  label: string;
  value: number | undefined;
  choices: number[];
  describe: (choice: number) => string;
  onChange: (value: number | undefined) => void;
}

function LimitSelect({ label, value, choices, describe, onChange }: LimitSelectProps) {
  // A number typed into the address still shows up as the chosen option.
  const options = value && !choices.includes(value) ? [...choices, value] : choices;
  return (
    <SelectField label={label} value={value ?? ""} onChange={(event) => onChange(Number(event.target.value) || undefined)}>
      <option value="">Any</option>
      {options.map((choice) => <option key={choice} value={choice}>{describe(choice)}</option>)}
    </SelectField>
  );
}
