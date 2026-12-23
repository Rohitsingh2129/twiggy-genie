"use client";

import { DishRow } from "@/components/DishRow";
import type { Dish } from "@/lib/types";
import { useCart } from "@/state/cart";

export function DishesPart({ dishes }: { dishes: Dish[] }) {
  const { add, busyDish } = useCart();
  return (
    <div className="bg-ticket px-4">
      <h2 className="sr-only">Dishes</h2>
      <ul>
        {dishes.map((dish) => <DishRow key={dish.id} dish={dish} onAdd={add} isBusy={busyDish === dish.id} />)}
      </ul>
    </div>
  );
}
