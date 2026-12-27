"use client";

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { STATUS_SENTENCE, timeOf } from "@/features/orders/order-words";
import { TiffinDrawing } from "@/features/orders/TiffinDrawing";
import { PlacedSlip } from "@/features/preview/PlacedSlip";
import { api } from "@/lib/api";
import { focusIfLost } from "@/lib/focus";
import { clockTime, STATUS_LABEL } from "@/lib/format";
import type { Order } from "@/lib/types";
import { useLoad } from "@/lib/use-load";
import { useChat } from "@/state/chat";
import { Bubble } from "./Bubble";
import { useOrderToTrack } from "./use-order-to-track";

interface OrderPartProps {
  order: Order;
  placed: boolean;
  /** It arrived while the user was here. */
  isNew: boolean;
}

export function OrderPart({ order, placed, isNew }: OrderPartProps) {
  const { messages } = useChat();
  const orderToTrack = useOrderToTrack();
  const orders = messages.flatMap((message) => message.parts).filter((part) => part.kind === "order");
  if (placed && orders.findLast((part) => part.placed)?.order === order) {
    const latest = orders.findLast((part) => part.order.id === order.id)?.order ?? order;
    return <PlacedOrder order={order} latest={latest} isNew={isNew} hasTrackButton={orderToTrack?.id !== order.id} />;
  }
  return (
    <Bubble className="flex flex-wrap items-center gap-x-4">
      <span className="wrap-any">
        <strong>{placed ? "Order placed" : STATUS_LABEL[order.status]}</strong>
        {placed ? " with " : ", your order from "}{order.restaurant_name}
      </span>
      <Link href={`/orders/${encodeURIComponent(order.id)}`} className="-my-2 inline-flex min-h-11 items-center font-semibold text-link underline decoration-edge underline-offset-4 hover:decoration-link">
        {order.status === "CANCELLED" || order.status === "DELIVERED" ? "See the order" : "Track the order"}
      </Link>
    </Bubble>
  );
}

interface PlacedOrderProps {
  order: Order;
  latest: Order;
  isNew: boolean;
  /** False while the buttons below the chat track the same order. */
  hasTrackButton: boolean;
}

function PlacedOrder({ order, latest, isNew, hasTrackButton }: PlacedOrderProps) {
  const slip = useRef<HTMLDivElement>(null);
  // Before other effects: a dish above that leaves the cart now would take the focus.
  useLayoutEffect(() => { if (isNew) focusIfLost(slip.current?.querySelector("h2")); }, [isNew]);
  return (
    <div className="mt-2.5 grid gap-4">
      <div ref={slip}><PlacedSlip order={order} isFresh={isNew} trackLook={hasTrackButton ? "plain" : null} /></div>
      {isNew ? <Progress order={latest} /> : <LoadedProgress orderId={order.id} />}
    </div>
  );
}

/** The kitchen has moved on since this chat was last open, so it asks again. */
function LoadedProgress({ orderId }: { orderId: string }) {
  const { data, isLoading } = useLoad(`order-${orderId}`, () => api.getOrder(orderId));
  if (data) return <Progress order={data} />;
  return isLoading ? <div className="h-44" /> : null; // Keeps the end of the chat in place.
}

/** The tiffin, small enough to leave the slip above it on the screen. */
function Progress({ order }: { order: Order }) {
  const time = timeOf(order, order.status);
  return (
    <div className="flex items-center gap-4 rounded-card border border-rule bg-card p-4">
      <TiffinDrawing status={order.status} className="h-36 w-20 shrink-0" />
      <p className="min-w-0">
        <strong className="block text-lg">{STATUS_LABEL[order.status]}{time && <span className="font-normal tabular">, {clockTime(time)}</span>}</strong>
        {STATUS_SENTENCE[order.status]}.
      </p>
    </div>
  );
}
