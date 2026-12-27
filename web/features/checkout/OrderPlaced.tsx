"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useOrderToTrack } from "@/features/chat/use-order-to-track";
import { Tiffin } from "@/features/orders/Tiffin";
import { PlacedSlip } from "@/features/preview/PlacedSlip";
import { focusMain } from "@/lib/focus-main";
import { rupees } from "@/lib/format";
import type { Order } from "@/lib/types";
import { useCart } from "@/state/cart";
import { useGeniePanel } from "@/state/genie-panel";
import { useNotices } from "@/state/notices";

export function OrderPlaced({ order, onNewCheckout }: { order: Order; onNewCheckout: () => void }) {
  const { cart } = useCart();
  const { announce } = useNotices();
  const { isOpen: isGenieOpen } = useGeniePanel();
  const hasNewerInGenie = useOrderToTrack() !== null && isGenieOpen;
  const heading = useRef<HTMLHeadingElement>(null);
  // Until the cart reloads it still holds the dishes just ordered.
  const [wasEmptied, setWasEmptied] = useState(false);
  if (!wasEmptied && cart?.items.length === 0) setWasEmptied(true);
  const hasNewDishes = wasEmptied && Boolean(cart?.items.length);

  useEffect(() => {
    heading.current?.focus();
    announce(`Order placed. ${order.restaurant_name}, ${rupees(order.total)}, arriving in about ${order.eta_minutes} minutes.`);
  }, [announce, order]);

  return (
    <>
      <h1 ref={heading} tabIndex={-1} className="text-3xl outline-none">Order placed</h1>
      <div className="mt-8 grid gap-8 @4xl:grid-cols-[24rem_minmax(0,1fr)] @4xl:gap-12">
        <div className="grid min-w-0 content-start gap-4">
          <PlacedSlip order={order} trackLook={hasNewerInGenie ? "plain" : "main"} />
          {hasNewDishes && <Button onClick={() => { focusMain(); onNewCheckout(); }}>Check out your new cart</Button>}
        </div>
        <section aria-label="Order progress" className="justify-self-start rounded-card border border-rule bg-card p-4 @max-4xl:w-full @4xl:px-8">
          <Tiffin order={order} />
        </section>
      </div>
    </>
  );
}
