import type { RefObject } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { clockTime, rupees } from "@/lib/format";
import type { Order } from "@/lib/types";
import { CancelOrder } from "./CancelOrder";
import { expectedAt, itemsInWords, STATUS_SENTENCE } from "./order-words";
import { TiffinDrawing } from "./TiffinDrawing";

interface ActiveOrderProps {
  order: Order;
  onCancelled: (order: Order) => void;
  onRefused: () => void;
  focusAfter: RefObject<HTMLElement | null>;
}

/** An order that is still on its way, with a small tiffin. */
export function ActiveOrder({ order, ...cancelProps }: ActiveOrderProps) {
  return (
    <li className="flex gap-4 border-b border-rule py-5 sm:gap-6">
      <TiffinDrawing status={order.status} className="h-36 w-18 shrink-0" />
      <div className="min-w-0 flex-1">
        <h3 className="text-xl">{STATUS_SENTENCE[order.status]}</h3>
        <p className="mt-1 font-semibold wrap-any">{order.restaurant_name}</p>
        <p className="wrap-any">{itemsInWords(order.items)}</p>
        <p className="tabular">{rupees(order.total)}. Expected around {clockTime(expectedAt(order))}.</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <ButtonLink look="main" href={`/orders/${order.id}`}>Track order<span className="sr-only"> from {order.restaurant_name}</span></ButtonLink>
          <CancelOrder order={order} {...cancelProps} />
        </div>
      </div>
    </li>
  );
}
