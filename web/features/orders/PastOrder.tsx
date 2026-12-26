import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { isOn } from "@/lib/features";
import { dayAndTime, rupees, STATUS_LABEL } from "@/lib/format";
import type { Order } from "@/lib/types";
import { fewItems } from "./order-words";
import { ReorderButton } from "./ReorderButton";

export function PastOrder({ order }: { order: Order }) {
  const isCancelled = order.status === "CANCELLED";
  const titleId = `order-${order.id}`;
  return (
    <li className="border-b border-rule py-3 text-[0.9375rem] leading-snug last:border-b-0">
      <div className="flex items-center justify-between gap-4 text-[1.0625rem]">
        <h3 id={titleId} className="min-w-0">
          <Link href={`/orders/${encodeURIComponent(order.id)}`} className="inline-flex min-h-11 items-center underline decoration-edge underline-offset-4 wrap-any hover:decoration-aubergine">{order.restaurant_name}</Link>
        </h3>
        <span className="font-bold tabular">{rupees(order.total)}</span>
      </div>
      <p className="wrap-any">{fewItems(order.items)}</p>
      <p className="mt-1 mb-1 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className={`flex items-center gap-1 font-semibold ${isCancelled ? "text-rani-ink" : "text-leaf-ink"}`}>
          <Icon name={isCancelled ? "close" : "check"} className="size-4" />{STATUS_LABEL[order.status]}
        </span>
        <span className="text-aubergine-soft tabular">{dayAndTime(order.placed_at)}</span>
      </p>
      {isOn("usual") && <ReorderButton orderId={order.id} label="Order again" describedBy={titleId} />}
    </li>
  );
}
