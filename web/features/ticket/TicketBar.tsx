"use client";

import { useRef, type ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import { Icon } from "@/components/ui/Icon";
import { useCart } from "@/state/cart";
import { useChat } from "@/state/chat";
import { useTicketSheet } from "@/state/ticket-sheet";
import { InkNumber } from "./InkNumber";
import { RollingRupees } from "./RollingRupees";
import { TicketSheet } from "./TicketSheet";
import { useIsWide } from "./useIsWide";
import { useNewTicketAfterOrder, useSheetFollowsChat } from "./useTicketEvents";

/** Phones: the top of the ticket, always in reach. Tapping it opens the rest. */
export function TicketBar({ groupControls }: { groupControls: ReactNode }) {
  const { isOpen, setOpen } = useTicketSheet();
  const { preview, placedOrder } = useChat();
  const isWide = useIsWide();
  const bar = useRef<HTMLButtonElement>(null);
  useSheetFollowsChat();
  useNewTicketAfterOrder();
  const amount = placedOrder?.total ?? preview?.total;

  return (
    <div className="relative shrink-0 border-t border-edge bg-ticket pb-[env(safe-area-inset-bottom)] lg:hidden">
      <span aria-hidden="true" className="absolute -top-1.5 left-1/2 h-3 w-12 -translate-x-1/2 rounded-xs bg-aubergine" />
      <button ref={bar} type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}
        className={`type-ticket flex min-h-14 w-full items-center gap-3 px-4 py-1.5 text-left focus-visible:-outline-offset-4 ${preview ? "bg-turmeric" : ""}`}>
        <span className="min-w-0 flex-1 text-lg leading-tight font-semibold">
          {placedOrder ? "Order placed" : preview ? "Check your order" : <CartSummary />}
        </span>
        <BarTotal amount={amount} />
        <Icon name="chevron" className="size-5 -rotate-90" />
        <span className="sr-only">Open ticket</span>
      </button>
      <AnimatePresence>
        {isOpen && isWide === false && <TicketSheet key="sheet" bar={bar} onClose={() => setOpen(false)} groupControls={groupControls} />}
      </AnimatePresence>
    </div>
  );
}

function CartSummary() {
  const { cart, error } = useCart();
  if (!cart) return error ? "Your ticket didn't load" : "Loading your ticket";
  const count = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  if (count === 0) return "Your ticket is empty";
  return (
    <>
      <InkNumber value={count} /> {count === 1 ? "item" : "items"}
      <span className="block truncate font-normal text-aubergine-soft">{cart.restaurant_name}</span>
    </>
  );
}

/** The preview's or order's own total when there is one, else the subtotal. */
function BarTotal({ amount }: { amount: number | undefined }) {
  const { cart } = useCart();
  const shown = amount ?? cart?.subtotal ?? 0;
  return shown > 0 && <span className="text-2xl font-bold"><RollingRupees amount={shown} /></span>;
}
