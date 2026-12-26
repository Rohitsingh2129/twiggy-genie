"use client";

import { AddControl } from "@/components/AddControl";
import { DishRow } from "@/components/DishRow";
import type { Dish } from "@/lib/types";

export function DishesPart({ dishes }: { dishes: Dish[] }) {
  return (
    <div className="rounded-sm border border-rule bg-ticket px-4">
      <h2 className="sr-only">Dishes</h2>
      <ul>
        {dishes.map((dish) => <DishRow key={dish.id} dish={dish} action={<AddControl dish={dish} />} />)}
      </ul>
    </div>
  );
}
