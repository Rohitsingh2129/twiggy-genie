"use client";

import { DishRow } from "@/components/DishRow";
import { plural } from "@/lib/format";
import type { Dish } from "@/lib/types";
import { useCart } from "@/state/cart";

/** "Idli Sambar (Large)" belongs under "Idli Sambar". */
const baseName = (name: string) => name.replace(/\s*\([^)]*\)$/, "");

function groupByBase(dishes: Dish[]): [string, Dish[]][] {
  const groups = new Map<string, Dish[]>();
  for (const dish of dishes) {
    const base = baseName(dish.name);
    groups.set(base, [...(groups.get(base) ?? []), dish]);
  }
  for (const versions of groups.values()) versions.sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));
  return [...groups];
}

export function MenuDishes({ dishes }: { dishes: Dish[] }) {
  const { add, busyDish } = useCart();
  return groupByBase(dishes).map(([base, versions]) => (
    <section key={base} aria-label={base} className="grid gap-x-8 border-b border-aubergine py-5 @2xl:grid-cols-[12rem_1fr]">
      <div>
        <h2 className="type-ticket text-2xl leading-tight wrap-any @2xl:sticky @2xl:top-4 @2xl:pt-3">{base}
          {versions.length > 1 && <span className="mt-1 block text-lg font-normal text-aubergine-soft">{plural(versions.length, "choice")}</span>}
        </h2>
      </div>
      <ul className="min-w-0">
        {versions.map((dish) => <DishRow key={dish.id} dish={dish} onAdd={add} isBusy={busyDish === dish.id} showRestaurant={false} />)}
      </ul>
    </section>
  ));
}
