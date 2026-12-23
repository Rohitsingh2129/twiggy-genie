import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { isOn } from "@/lib/features";
import { dayAndTime, rupees, STATUS_LABEL } from "@/lib/format";
import type { Order } from "@/lib/types";
import { itemsInWords } from "./order-words";
import { ReorderButton } from "./ReorderButton";

export function PastOrder({ order }: { order: Order }) {
  const isCancelled = order.status === "CANCELLED";
  const titleId = `order-${order.id}`;
  return (
    <li className="grid gap-x-6 gap-y-3 border-b border-rule py-4 sm:grid-cols-[1fr_auto]">
      <div className="min-w-0">
        <h3 id={titleId}>
          <Link href={`/orders/${order.id}`} className="inline-flex min-h-11 items-center text-lg underline decoration-edge underline-offset-4 wrap-any hover:decoration-aubergine">{order.restaurant_name}</Link>
        </h3>
        <p className="wrap-any">{itemsInWords(order.items)}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 tabular">
          <span className={`flex items-center gap-1 font-semibold ${isCancelled ? "text-rani-ink" : "text-leaf-ink"}`}>
            <Icon name={isCancelled ? "close" : "check"} className="size-4" />{STATUS_LABEL[order.status]}
          </span>
          <span className="font-bold">{rupees(order.total)}</span>
          <span className="text-aubergine-soft">{dayAndTime(order.placed_at)}</span>
        </p>
      </div>
      {isOn("usual") && <ReorderButton orderId={order.id} label="Order again" describedBy={titleId} />}
    </li>
  );
}
