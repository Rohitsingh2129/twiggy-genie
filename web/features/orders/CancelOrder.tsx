"use client";

import { useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { api, messageOf } from "@/lib/api";
import { rupees } from "@/lib/format";
import type { Order } from "@/lib/types";
import { useNotices } from "@/state/notices";
import { useAnnounceStatus } from "./use-announce-status";

interface CancelOrderProps {
  order: Order;
  onCancelled: (order: Order) => void;
  /** Cancelling failed, so what we show may be out of date. */
  onRefused: () => void;
  /** Gets focus afterwards, because the cancel button goes away. */
  focusAfter: RefObject<HTMLElement | null>;
}

export function CancelOrder({ order, onCancelled, onRefused, focusAfter }: CancelOrderProps) {
  const [isAsking, setAsking] = useState(false);
  const [isBusy, setBusy] = useState(false);
  const { notify } = useNotices();
  const announceStatus = useAnnounceStatus();

  const cancel = async () => {
    setBusy(true);
    const result = await api.cancelOrder(order.id).catch((error: unknown) => messageOf(error));
    // The dialog has to be closed before anything behind it can take focus.
    flushSync(() => { setBusy(false); setAsking(false); });
    focusAfter.current?.focus();
    if (typeof result === "string") {
      notify(result);
      onRefused();
    } else {
      onCancelled(result);
      announceStatus(result);
    }
  };

  return (
    <>
      {order.can_cancel && <Button look="danger" onClick={() => setAsking(true)}>Cancel order<span className="sr-only"> from {order.restaurant_name}</span></Button>}
      {/* Stays open if the kitchen starts meanwhile. The server then explains why it's too late. */}
      <Dialog isOpen={isAsking} title="Cancel this order?" onClose={() => setAsking(false)}>
        <p className="wrap-any">Your {rupees(order.total)} order from {order.restaurant_name} will stop, and nothing will be delivered.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          {/* The safe choice comes first, because the dialog focuses its first button. */}
          <Button onClick={() => setAsking(false)}>Keep the order</Button>
          <Button look="danger" disabled={isBusy} onClick={cancel}>Cancel this order</Button>
        </div>
      </Dialog>
    </>
  );
}
