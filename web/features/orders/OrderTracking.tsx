"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, ErrorNote, Skeleton } from "@/components/ui/States";
import { api, messageOf, RequestError } from "@/lib/api";
import { isOn } from "@/lib/features";
import { focusIfLost } from "@/lib/focus";
import { clockTime } from "@/lib/format";
import type { Order } from "@/lib/types";
import { useLoad } from "@/lib/use-load";
import { useCart } from "@/state/cart";
import { useNotices } from "@/state/notices";
import { CancelOrder } from "./CancelOrder";
import { LiveUpdates } from "./LiveUpdates";
import { OrderDetails } from "./OrderDetails";
import { expectedAt, isActive, STATUS_SENTENCE, timeOf } from "./order-words";
import { ReorderButton } from "./ReorderButton";
import { Tiffin } from "./Tiffin";

/** Null means there is no such order, which trying again can't change. */
async function loadOrder(id: string): Promise<Order | null> {
  try {
    return await api.getOrder(id);
  } catch (error) {
    if (error instanceof RequestError && error.status === 404) return null;
    throw error;
  }
}

export function OrderTracking({ orderId }: { orderId: string }) {
  const { data: order, error, reload, setData } = useLoad(`order-${orderId}`, () => loadOrder(orderId));
  const { cart } = useCart();
  const { announce, notify } = useNotices();
  const [isChecking, setChecking] = useState(false);
  const wasChecked = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const check = async () => {
    if (isChecking) return;
    setChecking(true);
    try {
      const next = await api.getOrder(orderId);
      setData(next);
      wasChecked.current = true;
      announce(`${STATUS_SENTENCE[next.status]}. ${arrival(next)}`);
    } catch (problem) {
      notify(messageOf(problem));
    } finally {
      setChecking(false);
    }
  };
  // The button leaves once the order is delivered.
  useEffect(() => { if (wasChecked.current) focusIfLost(heading.current); }, [order]);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-2 pb-6 lg:px-8">
      <Link href="/orders" className="inline-flex min-h-11 items-center gap-1 underline decoration-edge underline-offset-4 hover:decoration-aubergine">
        <Icon name="chevron" className="size-4 rotate-180" />All orders
      </Link>
      {order === null && (
        <EmptyState heading="h1" title="We couldn't find that order">
          <p>The link may be wrong, or the order belongs to another account.</p>
          <ButtonLink href="/orders">See all orders</ButtonLink>
        </EmptyState>
      )}
      {order === undefined && <h1 className="mt-2 mb-6 text-3xl">Order</h1>}
      {error && <div className="my-4"><ErrorNote message={error} onRetry={reload} /></div>}
      {order === undefined && !error && <Skeleton lines={7} label="Loading your order" />}
      {order && (
        <>
          <h1 ref={heading} tabIndex={-1} className="mt-2 text-3xl outline-none">{STATUS_SENTENCE[order.status]}</h1>
          <p className="mt-2 wrap-any">{order.restaurant_name}. {arrival(order)}</p>
          {isActive(order) && (isOn("liveTracking")
            ? <LiveUpdates order={order} onOrder={setData} />
            : <Button look={cart?.items.length ? "plain" : "main"} onClick={() => void check()} aria-disabled={isChecking} className="mt-4">{isChecking ? "Checking" : "Check for updates"}</Button>)}

          <div className="mt-6 grid gap-6 @4xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <section aria-label="Order progress" className="min-w-0 self-start rounded-sm border border-rule bg-ticket p-4 @2xl:p-6">
              <Tiffin order={order} />
            </section>
            <OrderDetails order={order}>
              {isActive(order) && <CancelOrder order={order} onCancelled={setData} onRefused={reload} focusAfter={heading} />}
              {!isActive(order) && isOn("usual") && <ReorderButton orderId={order.id} label="Order again" />}
            </OrderDetails>
          </div>
        </>
      )}
    </div>
  );
}

function arrival(order: Order): string {
  if (order.status === "CANCELLED") return "Nothing will be delivered.";
  const deliveredAt = timeOf(order, "DELIVERED");
  if (order.status === "DELIVERED") return deliveredAt ? `Arrived at ${clockTime(deliveredAt)}.` : "";
  return `Expected around ${clockTime(expectedAt(order))}.`;
}
