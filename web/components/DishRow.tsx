import type { ReactNode } from "react";
import Link from "next/link";
import { getDishPicture } from "@/lib/food";
import { allergensInWords, rupees } from "@/lib/format";
import type { Dish } from "@/lib/types";
import { FoodPhoto } from "./food/FoodPhoto";
import { Spice, VegMark } from "./ui/DishMarks";
import { Icon } from "./ui/Icon";

interface DishRowProps {
  dish: Dish;
  /** Usually <AddControl dish={dish} />. Never shown for a dish that can't be added. */
  action?: ReactNode;
  showRestaurant?: boolean;
  look?: "row" | "card";
  /** Shows why the dish is offered, when the server says so. */
  showReason?: boolean;
}

const LOOKS = {
  row: "border-b border-rule py-4 last:border-b-0",
  card: "overflow-hidden rounded-card border border-rule bg-card transition-shadow duration-150 hover:shadow-lift",
};

/** One dish, the same everywhere. It has no state of its own, so it also works
 *  outside the signed-in app. */
export function DishRow({ dish, action, showRestaurant = true, look = "row", showReason = false }: DishRowProps) {
  const blocked = [...(dish.available ? [] : ["Restaurant closed"]), ...dish.conflicts].join(". ");
  const picture = getDishPicture(dish);
  const button = !blocked && action;
  const details = <DishDetails dish={dish} blocked={blocked} showRestaurant={showRestaurant} showReason={showReason} />;

  if (look === "card") {
    return (
      <li className={`flex flex-col text-[0.9375rem] leading-snug ${LOOKS.card}`}>
        <FoodPhoto picture={picture} sizes="(min-width: 64rem) 22rem, (min-width: 40rem) 45vw, 92vw" />
        <div className="flex flex-1 flex-col gap-2 p-4">
          {details}
          {button && <div className="mt-auto self-end pt-1">{button}</div>}
        </div>
      </li>
    );
  }
  return (
    <li className={`flex items-start gap-3 text-[0.9375rem] leading-snug ${LOOKS.row}`}>
      <div className="flex min-w-0 flex-1 flex-col gap-2">{details}</div>
      <div className="grid w-28 shrink-0 gap-2">
        <FoodPhoto picture={picture} sizes="7rem" className="w-28 rounded-sm" />
        {button}
      </div>
    </li>
  );
}

function DishDetails({ dish, blocked, showRestaurant, showReason }: { dish: Dish; blocked: string; showRestaurant: boolean; showReason: boolean }) {
  const allergens = allergensInWords(dish.allergens);
  return (
    <>
      <div className="flex items-baseline justify-between gap-3 text-[1.0625rem]">
        <h3 className="min-w-0 leading-snug font-semibold wrap-any">{dish.name}</h3>
        <span className="shrink-0 font-bold tabular">{rupees(dish.price)}</span>
      </div>
      {showRestaurant && (
        <Link href={`/restaurants/${encodeURIComponent(dish.restaurant_id)}`} className="-my-3 self-start py-3 text-soft underline decoration-rule underline-offset-4 wrap-any hover:text-link hover:decoration-link">{dish.restaurant_name}</Link>
      )}
      <p className="flex flex-wrap gap-x-3 gap-y-1">
        <VegMark type={dish.veg_type} />
        <Spice level={dish.spice_level} />
        <span className="flex gap-x-3 whitespace-nowrap tabular">
          <span className="inline-flex items-center gap-1"><Icon name="star" className="size-3.5" />{dish.rating.toFixed(1)}<span className="sr-only"> out of 5 stars</span></span>
          <span>{dish.eta_minutes} min</span>
        </span>
      </p>
      {showReason && dish.reason && <p className="self-start rounded-sm bg-tint px-2 py-0.5 font-semibold text-on-tint wrap-any">{dish.reason}</p>}
      {allergens !== blocked && <p className="text-soft">{allergens}</p>}
      {blocked && <p className="flex items-start gap-1.5 text-danger"><Icon name="alert" className="size-4" />{blocked}</p>}
    </>
  );
}
