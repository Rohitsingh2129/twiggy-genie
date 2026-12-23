import type { ReactNode } from "react";
import { VegMark } from "@/components/ui/DishMarks";
import { dayAndTime, rupees } from "@/lib/format";
import type { Order } from "@/lib/types";

/** What was ordered and where it is going. `children` are the buttons. */
export function OrderDetails({ order, children }: { order: Order; children: ReactNode }) {
  return (
    <section aria-labelledby="order-details" className="min-w-0 self-start">
      <h2 id="order-details" className="text-xl">What you ordered</h2>
      <ul className="mt-3 border-t border-rule">
        {order.items.map((item) => (
          <li key={`${item.dish_id}-${item.person?.id ?? "me"}`} className="grid grid-cols-[2rem_1fr_auto] gap-x-2 border-b border-rule py-2.5">
            <span className="font-semibold tabular">{item.quantity} ×</span>
            <div className="min-w-0">
              <p className="wrap-any">{item.name}</p>
              <p className="flex flex-wrap gap-x-3 text-[0.9375rem]"><VegMark type={item.veg_type} />{item.person && <span className="wrap-any">For {item.person.name}</span>}</p>
            </div>
            <span className="tabular">{rupees(item.line_total)}</span>
          </li>
        ))}
      </ul>
      <p className="flex justify-between border-b-2 border-aubergine py-3 text-xl font-bold"><span>Total</span><span className="tabular">{rupees(order.total)}</span></p>
      <dl className="mt-4 grid gap-3">
        <div><dt className="text-aubergine-soft">Deliver to</dt><dd className="wrap-any">{order.address}</dd></div>
        <div><dt className="text-aubergine-soft">Placed</dt><dd className="tabular">{dayAndTime(order.placed_at)}, order {order.id}</dd></div>
      </dl>
      <div className="mt-6 grid justify-items-start gap-3">{children}</div>
    </section>
  );
}
