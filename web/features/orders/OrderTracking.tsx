"use client";

import { useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Skeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import { isOn } from "@/lib/features";
import { clockTime } from "@/lib/format";
import type { Order } from "@/lib/types";
import { useLoad } from "@/lib/use-load";
import { CancelOrder } from "./CancelOrder";
import { LiveUpdates } from "./LiveUpdates";
import { OrderDetails } from "./OrderDetails";
import { expectedAt, isActive, STATUS_SENTENCE, timeOf } from "./order-words";
import { ReorderButton } from "./ReorderButton";
import { Tiffin } from "./Tiffin";

export function OrderTracking({ orderId }: { orderId: string }) {
  const { data: order, error, isLoading, reload, setData } = useLoad(`order-${orderId}`, () => api.getOrder(orderId));
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 lg:px-8">
      <Link href="/orders" className="inline-flex min-h-11 items-center underline decoration-edge underline-offset-4 hover:decoration-aubergine">All orders</Link>
      {error && <><h1 className="mb-4 text-3xl">Order</h1><ErrorNote message={error} onRetry={reload} /></>}
      {!order && !error && <><h1 className="mb-6 text-3xl">Order</h1><Skeleton lines={7} label="Loading your order" /></>}
      {order && (
        <>
          <h1 ref={heading} tabIndex={-1} className="text-3xl outline-none sm:text-4xl">{STATUS_SENTENCE[order.status]}</h1>
          <p className="mt-2 text-lg wrap-any">{order.restaurant_name}. {arrival(order)}</p>
          {isActive(order) && (isOn("liveTracking")
            ? <LiveUpdates order={order} onOrder={setData} />
            : <Button onClick={reload} aria-disabled={isLoading} className="mt-3">{isLoading ? "Checking" : "Check for updates"}</Button>)}

          <div className="mt-6 grid gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Tiffin order={order} />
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
