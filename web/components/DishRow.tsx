import type { ReactNode } from "react";
import Link from "next/link";
import { allergensInWords, rupees } from "@/lib/format";
import type { Dish } from "@/lib/types";
import { Spice, VegMark } from "./ui/DishMarks";
import { Icon } from "./ui/Icon";

interface DishRowProps {
  dish: Dish;
  /** Usually <AddControl dish={dish} />. Never shown for a dish that can't be added. */
  action?: ReactNode;
  showRestaurant?: boolean;
  look?: "row" | "card";
}

const LOOKS = {
  row: "border-b border-rule py-4 last:border-b-0",
  card: "rounded-sm border border-rule bg-ticket p-4",
};

/** One dish, the same everywhere. It has no state of its own, so it also works
 *  outside the signed-in app. */
export function DishRow({ dish, action, showRestaurant = true, look = "row" }: DishRowProps) {
  const blocked = [...(dish.available ? [] : ["Restaurant closed"]), ...dish.conflicts].join(". ");
  const allergens = allergensInWords(dish.allergens);
  return (
    <li className={`flex flex-col gap-2 text-[0.9375rem] leading-snug ${LOOKS[look]}`}>
      <div className="flex items-baseline justify-between gap-4 text-[1.0625rem]">
        <h3 className="min-w-0 leading-snug font-semibold wrap-any">{dish.name}</h3>
        <span className="font-bold tabular">{rupees(dish.price)}</span>
      </div>
      {showRestaurant && (
        <Link href={`/restaurants/${encodeURIComponent(dish.restaurant_id)}`} className="-my-3 self-start py-3 text-aubergine-soft underline decoration-rule underline-offset-4 wrap-any hover:decoration-aubergine">{dish.restaurant_name}</Link>
      )}
      <p className="mt-auto flex flex-wrap gap-x-3 gap-y-1">
        <VegMark type={dish.veg_type} />
        <Spice level={dish.spice_level} />
        <span className="inline-flex items-center gap-1 tabular"><Icon name="star" className="size-3.5" />{dish.rating.toFixed(1)}<span className="sr-only"> out of 5 stars</span></span>
        <span className="tabular">{dish.eta_minutes} min</span>
      </p>
      <div className="flex items-center justify-between gap-4">
        <div className="grid min-w-0 gap-1">
          {allergens !== blocked && <p className="text-aubergine-soft">{allergens}</p>}
          {blocked && <p className="flex items-start gap-1.5 text-rani-ink"><Icon name="alert" className="size-4" />{blocked}</p>}
        </div>
        {!blocked && action && <div className="shrink-0">{action}</div>}
      </div>
    </li>
  );
}
