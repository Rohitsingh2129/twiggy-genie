import Link from "next/link";
import { CuisineArt } from "@/components/cuisine/CuisineArt";
import { Icon } from "@/components/ui/Icon";
import { rupees } from "@/lib/format";
import { hoursOf } from "@/lib/hours";
import type { Restaurant } from "@/lib/types";

/** The link is stretched over the whole card by its ::after. */
export function RestaurantCard({ restaurant }: { restaurant: Restaurant }) {
  const { is_open: isOpen } = restaurant;
  return (
    <li className={`relative flex items-start gap-4 rounded-sm border border-rule p-4 text-[0.9375rem] leading-snug hover:border-edge ${isOpen ? "bg-ticket" : "text-aubergine-soft"}`}>
      <CuisineArt cuisine={restaurant.cuisine} className={`size-16 ${isOpen ? "" : "opacity-45"}`} />
      <div className="grid min-w-0 flex-1 gap-1">
        <h3 className="text-[1.0625rem] leading-snug font-semibold wrap-any">
          <Link href={`/restaurants/${encodeURIComponent(restaurant.id)}`} className="after:absolute after:inset-0">{restaurant.name}</Link>
        </h3>
        <p>{restaurant.cuisine}<span className="text-aubergine-soft">, {restaurant.veg_dish_count} of {restaurant.dish_count} dishes veg</span></p>
        <p className="flex flex-wrap gap-x-3 gap-y-1 tabular">
          <span className="inline-flex items-center gap-1"><Icon name="star" className="size-3.5" />{restaurant.rating.toFixed(1)}<span className="sr-only"> out of 5 stars</span></span>
          <span>{restaurant.eta_minutes} min</span>
          <span>from {rupees(restaurant.price_from)}</span>
        </p>
        {isOpen
          ? <p className="font-semibold text-leaf-ink">Open now</p>
          : <p><strong>Closed now.</strong> Usual hours are {hoursOf(restaurant)}.</p>}
      </div>
    </li>
  );
}
