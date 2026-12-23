"use client";

import { rupees } from "@/lib/format";
import type { Dish } from "@/lib/types";
import { Button } from "./ui/Button";
import { Spice, VegMark } from "./ui/DishMarks";
import { Icon } from "./ui/Icon";

interface DishRowProps {
  dish: Dish;
  onAdd: (dish: Dish) => void;
  isBusy?: boolean;
  /** Hide it on a menu page, where every dish has the same restaurant. */
  showRestaurant?: boolean;
}

/** One dish as a compact row. Used in chat, menus and group orders. */
export function DishRow({ dish, onAdd, isBusy = false, showRestaurant = true }: DishRowProps) {
  const blocked = !dish.available ? "Restaurant closed" : dish.conflicts.join(". ");
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-b border-rule py-3 last:border-b-0">
      <div className="min-w-0">
        <h3 className="text-[1.0625rem] font-semibold leading-snug wrap-any">{dish.name}</h3>
        <p className="text-aubergine-soft wrap-any">{showRestaurant && `${dish.restaurant_name}, `}{dish.eta_minutes} min</p>
        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[0.9375rem]">
          <VegMark type={dish.veg_type} />
          <Spice level={dish.spice_level} />
          <span className="inline-flex items-center gap-1 tabular"><Icon name="star" className="size-3.5" />{dish.rating.toFixed(1)}<span className="sr-only"> out of 5 stars</span></span>
        </p>
        {blocked && <p className="mt-1 flex items-center gap-1.5 text-rani-ink"><Icon name="alert" className="size-4" />{blocked}</p>}
      </div>
      <div className="grid justify-items-end gap-1.5">
        <span className="text-lg font-bold tabular">{rupees(dish.price)}</span>
        {!blocked && (
          // aria-disabled instead of disabled, so the keyboard focus stays here.
          <Button aria-disabled={isBusy} onClick={() => { if (!isBusy) onAdd(dish); }} aria-label={`Add ${dish.name}, ${rupees(dish.price)}`}>
            <Icon name="plus" className="size-4" />Add
          </Button>
        )}
      </div>
    </li>
  );
}
