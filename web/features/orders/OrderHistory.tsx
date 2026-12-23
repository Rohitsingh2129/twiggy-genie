"use client";

import { useEffect, useRef } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState, ErrorNote, Skeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import type { Order } from "@/lib/types";
import { useLoad } from "@/lib/use-load";
import { ActiveOrder } from "./ActiveOrder";
import { isActive } from "./order-words";
import { PastOrder } from "./PastOrder";

const REFRESH_MS = 10_000;

export function OrderHistory() {
  const { data: orders, error, reload, setData } = useLoad("orders", api.getOrders);
  const heading = useRef<HTMLHeadingElement>(null);
  const active = orders?.filter(isActive) ?? [];
  const past = orders?.filter((order) => !isActive(order)) ?? [];
  const hasActive = active.length > 0;

  // One plain refresh for the whole list, instead of one stream per order.
  useEffect(() => {
    if (!hasActive) return;
    const timer = setInterval(() => { if (!document.hidden) reload(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [hasActive, reload]);

  const replace = (next: Order) => setData((orders ?? []).map((order) => (order.id === next.id ? next : order)));

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 lg:px-8">
      <h1 ref={heading} tabIndex={-1} className="text-3xl outline-none">Orders</h1>
      <div className="mt-6 grid gap-8">
        {error && <ErrorNote message={error} onRetry={reload} />}
        {!orders && !error && <Skeleton lines={6} label="Loading your orders" />}
        {orders?.length === 0 && (
          <EmptyState title="No orders yet">
            <p>Tell Genie what you feel like eating. Your orders will be listed here.</p>
            <ButtonLink href="/chat" look="main">Start an order in chat</ButtonLink>
          </EmptyState>
        )}
        {hasActive && (
          <section aria-labelledby="active-orders">
            <h2 id="active-orders" className="text-xl">In progress</h2>
            <ul className="mt-3 border-t-2 border-aubergine">
              {active.map((order) => <ActiveOrder key={order.id} order={order} onCancelled={replace} onRefused={reload} focusAfter={heading} />)}
            </ul>
          </section>
        )}
        {past.length > 0 && (
          <section aria-labelledby="past-orders">
            <h2 id="past-orders" className="text-xl">Past orders</h2>
            <ul className="mt-3 border-t border-rule">{past.map((order) => <PastOrder key={order.id} order={order} />)}</ul>
          </section>
        )}
      </div>
    </div>
  );
}
