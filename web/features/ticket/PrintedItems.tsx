import { VegMark } from "@/components/ui/DishMarks";
import { rupees } from "@/lib/format";
import type { CartItem } from "@/lib/types";

/** Dishes that can no longer be changed: on a preview and on a placed order. */
export function PrintedItems({ items, isStruck = false }: { items: CartItem[]; isStruck?: boolean }) {
  return (
    <ul className={isStruck ? "text-aubergine-soft line-through decoration-rani decoration-2" : ""}>
      {items.map((item) => (
        <li key={`${item.dish_id} ${item.person?.id ?? ""}`} className="grid grid-cols-[2.25rem_1fr_auto] gap-x-1 border-b border-dashed border-rule py-2 text-lg leading-6">
          <span className="font-bold">{item.quantity}<span className="sr-only"> times</span></span>
          <div className="min-w-0 wrap-any">
            <span className="font-semibold">{item.name}</span>
            <span className="flex flex-wrap gap-x-3 text-aubergine-soft">
              <VegMark type={item.veg_type} />{item.person && <span>For {item.person.name}</span>}
            </span>
          </div>
          <span className="pl-2 font-semibold">{rupees(item.line_total)}</span>
        </li>
      ))}
    </ul>
  );
}
