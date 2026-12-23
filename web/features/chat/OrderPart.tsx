import Link from "next/link";
import { STATUS_LABEL } from "@/lib/format";
import type { Order } from "@/lib/types";

/** One line about an order, with a way to follow it. */
export function OrderPart({ order, placed }: { order: Order; placed: boolean }) {
  return (
    <p className="flex flex-wrap items-center gap-x-4">
      <span className="wrap-any">
        <strong>{placed ? "Order placed" : STATUS_LABEL[order.status]}</strong>
        {placed ? " with " : ", your order from "}{order.restaurant_name}
      </span>
      <Link href={`/orders/${encodeURIComponent(order.id)}`} className="inline-flex min-h-11 items-center font-semibold underline decoration-edge underline-offset-4 hover:decoration-aubergine">
        {order.status === "CANCELLED" || order.status === "DELIVERED" ? "See the order" : "Track the order"}
      </Link>
    </p>
  );
}
