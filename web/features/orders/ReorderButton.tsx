"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { api, messageOf } from "@/lib/api";
import type { ReorderResult } from "@/lib/types";
import { useCart } from "@/state/cart";
import { useNotices } from "@/state/notices";
import { useTicketSheet } from "@/state/ticket-sheet";
import { dishCount } from "./order-words";

/** Puts a past order back on the ticket. The server replaces whatever is
 *  there, so ask first when the ticket already has dishes. */
export function ReorderButton({ orderId, label, describedBy }: { orderId: string; label: string; describedBy?: string }) {
  const { cart, receive } = useCart();
  const { setOpen } = useTicketSheet();
  const { announce, notify } = useNotices();
  const [isAsking, setAsking] = useState(false);
  const [isBusy, setBusy] = useState(false);
  const [skipped, setSkipped] = useState<ReorderResult["skipped"]>([]);

  const reorder = async () => {
    setBusy(true);
    try {
      const result = await api.reorder(orderId);
      receive(result.cart);
      setSkipped(result.skipped);
      if (result.cart.items.length) announce(`Your ticket now has ${dishCount(result.cart.items)} from this order.`);
      // With dishes left out, stay here so the reasons can be read first.
      if (!result.skipped.length) setOpen(true);
    } catch (error) {
      notify(messageOf(error));
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };

  const press = () => {
    if (isBusy) return;
    if (cart?.items.length) setAsking(true);
    else void reorder();
  };

  return (
    <div className="grid content-center justify-items-start gap-2">
      <Button aria-disabled={isBusy} aria-describedby={describedBy} onClick={press}>{label}</Button>
      {skipped.length > 0 && (
        <div role="alert" className="border-l-4 border-turmeric bg-turmeric-wash px-3 py-2 wrap-any">
          <p className="font-semibold">Left off your ticket</p>
          <ul>{skipped.map(({ name, reason }) => <li key={name}>{name}: {reason}</li>)}</ul>
          <Button look="quiet" className="px-0!" onClick={() => setOpen(true)}>See the ticket</Button>
        </div>
      )}
      <Dialog isOpen={isAsking} title="Replace your ticket?" onClose={() => setAsking(false)}>
        <p>Your ticket has {dishCount(cart?.items ?? [])}. This order would take their place.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button onClick={() => setAsking(false)}>Keep my ticket</Button>
          <Button look="main" disabled={isBusy} onClick={reorder}>Replace my ticket</Button>
        </div>
      </Dialog>
    </div>
  );
}
