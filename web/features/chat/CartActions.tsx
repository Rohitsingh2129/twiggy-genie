"use client";

import { useLayoutEffect, useRef } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { focusMain } from "@/lib/focus-main";
import { cartInWords } from "@/lib/format";
import type { Cart } from "@/lib/types";

interface CartActionsProps {
  cart: Cart;
  /** False while a preview is open, because that has its own Place order. */
  canOrderHere: boolean;
  isWaiting: boolean;
  /** Something else is the yellow action. */
  hasMainAction: boolean;
  /** Asks Genie for a preview. It places nothing. */
  onOrderHere: () => void;
}

/** What is in the shared cart, and the two ways to order it. */
export function CartActions({ cart, canOrderHere, isWaiting, hasMainAction, onOrderHere }: CartActionsProps) {
  const bar = useRef<HTMLElement>(null);
  // The panel stays open at checkout but this bar doesn't, so the focus on its link would be lost.
  useLayoutEffect(() => {
    const element = bar.current;
    return () => { if (element?.contains(document.activeElement)) focusMain(); };
  }, []);

  return (
    <section ref={bar} aria-label="Order your cart" className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-3 @3xl:px-8">
      <p className="flex min-w-0 flex-1 basis-full items-center gap-2 @2xl:basis-0">
        <Icon name="bag" className="size-5 text-link" />
        <span className="min-w-0 truncate"><span className="font-bold tabular">{cartInWords(cart)}</span> from {cart.restaurant_name}</span>
      </p>
      <div className="flex flex-1 gap-2 @2xl:flex-none">
        <ButtonLink href="/checkout" className="flex-1 whitespace-nowrap">Go to checkout</ButtonLink>
        {canOrderHere && (
          <Button look={hasMainAction ? "plain" : "main"} aria-disabled={isWaiting} onClick={() => { if (!isWaiting) onOrderHere(); }} className="flex-1 whitespace-nowrap aria-disabled:cursor-not-allowed">Order here</Button>
        )}
      </div>
    </section>
  );
}
