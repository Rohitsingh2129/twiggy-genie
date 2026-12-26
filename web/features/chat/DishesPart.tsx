"use client";

import { useEffect, useRef } from "react";
import { AddControl } from "@/components/AddControl";
import { DishRow } from "@/components/DishRow";
import { Button } from "@/components/ui/Button";
import { rupees } from "@/lib/format";
import type { Dish, Replaced } from "@/lib/types";
import { useCart } from "@/state/cart";

interface DishesPartProps {
  dishes: Dish[];
  replaces: Replaced | null;
  /** They arrived while the user was here. */
  isNew: boolean;
}

/** The options Genie found. Add and Swap change the cart directly, without Genie. */
export function DishesPart({ dishes, replaces, isNew }: DishesPartProps) {
  const { cart, busyDish, swap } = useCart();
  const inCart = new Set(cart?.items.map((item) => item.dish_id));
  const old = replaces && inCart.has(replaces.dish_id) ? replaces : null;

  // Following the reply to its end would scroll past the best option.
  const list = useRef<HTMLElement>(null);
  useEffect(() => { if (isNew) list.current?.scrollIntoView({ block: "start" }); }, [isNew]);

  return (
    <section ref={list} className="scroll-mt-20 rounded-card border border-rule bg-card px-3 @md:px-4">
      <h2 className={old ? "border-b border-rule py-3 text-[1.0625rem] font-semibold wrap-any" : "sr-only"}>{old ? `Instead of ${old.name}` : "Options"}</h2>
      <ol>
        {dishes.map((dish) => (
          <DishRow key={dish.id} dish={dish} showReason action={old && !inCart.has(dish.id)
            ? <Button aria-disabled={busyDish !== null} onClick={() => { if (!busyDish) void swap(dish, old); }} aria-label={`Swap ${old.name} for ${dish.name}, ${rupees(dish.price)}`} className="w-28">Swap</Button>
            : <AddControl dish={dish} />} />
        ))}
      </ol>
    </section>
  );
}
