import type { ReactNode } from "react";
import { VegMark } from "@/components/ui/DishMarks";
import { dayAndTime, rupees } from "@/lib/format";
import type { Order } from "@/lib/types";

export function OrderDetails({ order, children }: { order: Order; children: ReactNode }) {
  return (
    <section aria-labelledby="order-details" className="min-w-0 self-start rounded-sm border border-rule bg-ticket p-4 text-[0.9375rem] leading-snug @2xl:p-6">
      <h2 id="order-details" className="text-xl">What you ordered</h2>
      <ul className="mt-3 border-t border-rule">
        {order.items.map((item) => (
          <li key={`${item.dish_id}-${item.person?.id ?? "me"}`} className="grid grid-cols-[2rem_1fr_auto] gap-x-2 border-b border-rule py-3">
            <span className="text-[1.0625rem] font-bold tabular">{item.quantity} ×</span>
            <div className="min-w-0">
              <p className="text-[1.0625rem] font-semibold wrap-any">{item.name}</p>
              <p className="mt-1 flex flex-wrap gap-x-3"><VegMark type={item.veg_type} />{item.person && <span className="wrap-any">For {item.person.name}</span>}</p>
            </div>
            <span className="text-[1.0625rem] font-bold tabular">{rupees(item.line_total)}</span>
          </li>
        ))}
      </ul>
      <p className="flex justify-between border-b-2 border-aubergine py-3 text-xl font-bold"><span>Total</span><span className="tabular">{rupees(order.total)}</span></p>
      <dl className="mt-4 grid gap-3">
        <div><dt className="text-aubergine-soft">Deliver to</dt><dd className="text-[1.0625rem] wrap-any">{order.address}</dd></div>
        <div><dt className="text-aubergine-soft">Placed</dt><dd className="text-[1.0625rem] tabular wrap-any">{dayAndTime(order.placed_at)}, order {order.id}</dd></div>
      </dl>
      <div className="mt-6 grid justify-items-start gap-3 text-[1.0625rem] empty:hidden">{children}</div>
    </section>
  );
}
