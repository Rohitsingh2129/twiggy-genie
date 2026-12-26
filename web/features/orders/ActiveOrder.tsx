import type { RefObject } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { clockTime, rupees } from "@/lib/format";
import type { Order } from "@/lib/types";
import { CancelOrder } from "./CancelOrder";
import { expectedAt, fewItems, STATUS_SENTENCE } from "./order-words";
import { TiffinDrawing } from "./TiffinDrawing";

interface ActiveOrderProps {
  order: Order;
  /** Whether tracking it is the screen's one yellow action. */
  isMain: boolean;
  onCancelled: (order: Order) => void;
  onRefused: () => void;
  focusAfter: RefObject<HTMLElement | null>;
}

export function ActiveOrder({ order, isMain, ...cancelProps }: ActiveOrderProps) {
  return (
    <li className="flex gap-4 rounded-sm border border-rule bg-ticket p-4 text-[0.9375rem] leading-snug @2xl:gap-6 @2xl:p-6">
      <TiffinDrawing status={order.status} className="h-36 w-18 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-4 text-[1.0625rem]">
          <h3 className="min-w-0 leading-snug wrap-any">{order.restaurant_name}</h3>
          <span className="font-bold tabular">{rupees(order.total)}</span>
        </div>
        <p className="mt-1 font-semibold">{STATUS_SENTENCE[order.status]}</p>
        <p className="mt-1 wrap-any">{fewItems(order.items)}</p>
        <p className="mt-1 text-aubergine-soft tabular">Expected around {clockTime(expectedAt(order))}</p>
        <div className="mt-4 flex flex-wrap gap-3 text-[1.0625rem]">
          <ButtonLink look={isMain ? "main" : "plain"} href={`/orders/${encodeURIComponent(order.id)}`}>Track order<span className="sr-only"> from {order.restaurant_name}</span></ButtonLink>
          <CancelOrder order={order} {...cancelProps} />
        </div>
      </div>
    </li>
  );
}
