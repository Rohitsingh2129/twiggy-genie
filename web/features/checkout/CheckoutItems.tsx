"use client";

import { useEffect, useRef, type RefObject } from "react";
import Link from "next/link";
import { VegMark } from "@/components/ui/DishMarks";
import { QuantityStepper } from "@/features/ticket/QuantityStepper";
import { focusIfLost } from "@/lib/focus";
import { rupees } from "@/lib/format";
import type { Cart, CartItem } from "@/lib/types";
import { useCart } from "@/state/cart";

interface CheckoutItemsProps {
  heading: RefObject<HTMLHeadingElement | null>;
  cart: Cart;
  items: CartItem[];
  /** False when the items are newer than the server's preview. */
  hasPrices: boolean;
  isUpdating: boolean;
  isLocked: boolean;
  onChange: () => void;
}

export function CheckoutItems({ heading, cart, items, hasPrices, isUpdating, isLocked, onChange }: CheckoutItemsProps) {
  const { busyDish, setQuantity, remove } = useCart();
  const list = useRef<HTMLUListElement>(null);
  const removedAt = useRef<number | null>(null);

  // The pressed Remove button leaves with its line.
  useEffect(() => {
    if (removedAt.current === null) return;
    const buttons = [...(list.current?.querySelectorAll<HTMLElement>("[data-remove]") ?? [])];
    focusIfLost(buttons[Math.min(removedAt.current, buttons.length - 1)]);
    removedAt.current = null;
  }, [items.length]);

  const change = (item: CartItem, act: () => Promise<void>) => {
    if (isLocked || busyDish === item.dish_id) return;
    onChange();
    void act();
  };

  return (
    <section aria-labelledby="checkout-items" className="rounded-sm border border-rule bg-ticket px-4 pt-4 @2xl:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 ref={heading} id="checkout-items" tabIndex={-1} className="scroll-mt-6 text-xl outline-none wrap-any">{cart.restaurant_name ?? "Your dishes"}</h2>
        {cart.restaurant_id && !isLocked && (
          <Link href={`/restaurants/${encodeURIComponent(cart.restaurant_id)}`} className="inline-flex min-h-11 items-center underline decoration-edge underline-offset-4 hover:decoration-aubergine">Add more dishes</Link>
        )}
      </div>
      <ul ref={list} className="mt-2">
        {items.map((item, i) => {
          const spokenName = item.person ? `${item.name} for ${item.person.name}` : item.name;
          return (
            <li key={`${item.dish_id} ${item.person?.id ?? ""}`} className="grid grid-cols-[2rem_1fr_auto] gap-x-2 border-t border-rule py-4 text-[0.9375rem]">
              <span className="text-[1.0625rem] leading-snug font-bold tabular">{item.quantity} ×</span>
              <h3 className="min-w-0 text-[1.0625rem] leading-snug font-semibold wrap-any">{item.name}</h3>
              <span className="text-[1.0625rem] leading-snug font-bold tabular">
                {hasPrices ? rupees(item.line_total)
                  : isUpdating && <span aria-hidden="true" className="inline-block h-4 w-14 animate-[shimmer_1.4s_ease-in-out_infinite] rounded-sm bg-steel-deep" />}
              </span>
              <p className="col-start-2 col-end-4 mt-1 flex flex-wrap gap-x-3">
                <VegMark type={item.veg_type} />
                {item.person && <span className="wrap-any">For {item.person.name}</span>}
              </p>
              <div className="col-start-2 col-end-4 mt-2 flex items-center justify-between">
                <QuantityStepper name={spokenName} quantity={item.quantity} isLocked={isLocked}
                  onChange={(quantity) => change(item, () => setQuantity(item, quantity))} />
                <button type="button" data-remove aria-label={`Remove ${spokenName}`} aria-disabled={isLocked}
                  onClick={() => { removedAt.current = i; change(item, () => remove(item)); }}
                  className="-mr-2 min-h-11 px-2 underline decoration-edge underline-offset-4 hover:decoration-aubergine aria-disabled:cursor-not-allowed aria-disabled:text-edge">Remove</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
