"use client";

import { api } from "@/lib/api";
import { plural, rupees } from "@/lib/format";
import { useLoad } from "@/lib/use-load";
import { itemsInWords } from "./order-words";
import { ReorderButton } from "./ReorderButton";

/** Orders this person repeats. An extra, so it stays silent if it fails. */
export function UsualOrders() {
  const { data: usual } = useLoad("usual", api.getUsual);
  if (!usual?.length) return null;

  return (
    <section aria-labelledby="usual-title">
      <h2 id="usual-title" className="text-xl">Your usual</h2>
      <ul className="mt-2 border-t border-rule">
        {usual.map((order) => {
          const id = `usual-${order.order_id}`;
          return (
            <li key={order.order_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule py-3">
              <div id={id} className="min-w-48 flex-1">
                <p className="font-semibold wrap-any">{itemsInWords(order.items)}</p>
                <p className="text-aubergine-soft wrap-any">{order.restaurant_name}, <span className="tabular">{rupees(order.total)}</span>, ordered {plural(order.times_ordered, "time")}</p>
              </div>
              {order.available
                ? <ReorderButton orderId={order.order_id} label="Add to ticket" describedBy={id} />
                : <p className="text-aubergine-soft">Closed right now</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
