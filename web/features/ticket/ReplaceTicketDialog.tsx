"use client";

import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useCart } from "@/state/cart";

export function ReplaceTicketDialog() {
  const { replacing, confirmReplace, cancelReplace } = useCart();
  return (
    <Dialog isOpen={replacing !== null} title="Start a new cart?" onClose={cancelReplace}>
      <p className="wrap-any">{replacing?.message}</p>
      <div className="mt-5 grid gap-3">
        {/* First, so it gets focus and a second press of Enter clears nothing. */}
        <Button onClick={cancelReplace}>Keep my cart</Button>
        <Button look="main" onClick={() => void confirmReplace()} className="wrap-any">Clear cart and add {replacing?.dish.name}</Button>
      </div>
    </Dialog>
  );
}
