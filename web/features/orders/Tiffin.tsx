"use client";

import { Icon } from "@/components/ui/Icon";
import { clockTime, STATUS_LABEL } from "@/lib/format";
import { ORDER_STEPS, type Order } from "@/lib/types";
import { timeOf } from "./order-words";
import { DRAWING_HEIGHT, DRAWING_WIDTH, TIER_HEIGHT, TIERS_TOP, TiffinDrawing } from "./TiffinDrawing";

/** The tiffin with a label beside each tier. The list is in time order for
 *  screen readers and flipped on screen, because tiers fill from the bottom. */
export function Tiffin({ order }: { order: Order }) {
  if (order.status === "CANCELLED") return <CancelledTiffin order={order} />;
  const current = ORDER_STEPS.indexOf(order.status);

  return (
    <div className="flex">
      <div className="shrink-0" style={{ width: DRAWING_WIDTH, height: DRAWING_HEIGHT }}>
        <TiffinDrawing status={order.status} className="size-full" />
      </div>
      <ol aria-label="Order progress" className="flex min-w-0 flex-1 flex-col-reverse self-start" style={{ paddingTop: TIERS_TOP }}>
        {ORDER_STEPS.map((step, i) => {
          const time = timeOf(order, step);
          const isCurrent = i === current;
          return (
            <li key={step} aria-current={isCurrent ? "step" : undefined} style={{ height: TIER_HEIGHT }}
              className="flex flex-col justify-center border-t border-rule pl-3 leading-tight">
              <span className={i > current ? "text-aubergine-soft" : isCurrent ? "text-lg font-bold" : "font-semibold"}>{STATUS_LABEL[step]}</span>
              {i > current && <span className="sr-only">Not yet</span>}
              {i <= current && (
                <span className="flex items-center gap-1.5 text-[0.9375rem] tabular">
                  {isCurrent && step !== "DELIVERED"
                    ? <><span aria-hidden="true" className="size-2.5 rounded-full bg-rani" /><span className="font-semibold text-rani-ink">Now</span></>
                    : <Icon name="check" className="size-4 text-leaf-ink" />}
                  {time && clockTime(time)}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function CancelledTiffin({ order }: { order: Order }) {
  return (
    <div className="flex items-center gap-4">
      <TiffinDrawing status="CANCELLED" className="h-72 w-36 shrink-0" />
      <ol aria-label="What happened" className="min-w-0 flex-1 border-b border-rule">
        {order.timeline.map(({ status, at }) => (
          <li key={status} className="border-t border-rule py-2.5 leading-tight">
            <span className={`block ${status === "CANCELLED" ? "text-lg font-bold text-rani-ink" : "font-semibold"}`}>{STATUS_LABEL[status]}</span>
            <span className="text-[0.9375rem] tabular">{clockTime(at)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
