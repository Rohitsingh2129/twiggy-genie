"use client";

import { useEffect, useRef } from "react";
import { focusIfLost } from "@/lib/focus";
import { rupees } from "@/lib/format";
import type { Dish } from "@/lib/types";
import { useCart } from "@/state/cart";
import { Button } from "./ui/Button";
import { Icon } from "./ui/Icon";

const MOST = 50; // The server allows 1 to 50.
const STEP = "flex size-11 items-center justify-center hover:bg-tint aria-disabled:cursor-not-allowed";

export function AddControl({ dish }: { dish: Dish }) {
  const { cart, busyDish, add, setQuantity, remove } = useCart();
  const line = cart?.items.find((item) => item.dish_id === dish.id && item.person === null);
  const isBusy = busyDish === dish.id;
  const isIn = line !== undefined;
  const main = useRef<HTMLButtonElement>(null);
  const wasPressed = useRef(false);

  // Add and the stepper replace each other, which would drop the keyboard focus.
  useEffect(() => {
    if (wasPressed.current) focusIfLost(main.current);
    wasPressed.current = false;
  }, [isIn]);

  const press = (act: () => Promise<void>, isSwitch = false) => {
    if (isBusy) return;
    wasPressed.current = isSwitch;
    void act();
  };

  // aria-disabled instead of disabled, so the keyboard focus stays here.
  if (!line) {
    return (
      <Button ref={main} look="add" aria-disabled={isBusy} onClick={() => press(() => add(dish), true)} aria-label={`Add ${dish.name}, ${rupees(dish.price)}`} className="w-28">
        <Icon name="plus" className="size-4" />Add
      </Button>
    );
  }
  const { quantity } = line;
  return (
    <div role="group" aria-label={`${dish.name}, ${quantity} in your cart`} className="flex h-11 w-28 items-center justify-between rounded-sm border border-link bg-card text-link">
      <button type="button" aria-disabled={isBusy} onClick={() => press(() => (quantity > 1 ? setQuantity(line, quantity - 1) : remove(line)), quantity === 1)}
        aria-label={quantity > 1 ? `One fewer ${dish.name}` : `Remove ${dish.name}`} className={STEP}><Icon name="minus" className="size-4" /></button>
      <span aria-hidden="true" className="font-bold tabular">{quantity}</span>
      <button ref={main} type="button" aria-disabled={isBusy || quantity >= MOST} onClick={() => { if (quantity < MOST) press(() => setQuantity(line, quantity + 1)); }}
        aria-label={`One more ${dish.name}`} className={STEP}><Icon name="plus" className="size-4" /></button>
    </div>
  );
}
