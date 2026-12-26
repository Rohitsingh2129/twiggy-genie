import Link from "next/link";
import { FoodPhoto } from "@/components/food/FoodPhoto";
import { Icon } from "@/components/ui/Icon";
import { getRestaurantPicture } from "@/lib/food";
import { rupees } from "@/lib/format";
import { hoursOf } from "@/lib/hours";
import type { Restaurant } from "@/lib/types";

/** The link is stretched over the whole card by its ::after. On phones the photo
 *  is small and beside the text, so more restaurants fit on the screen. */
export function RestaurantCard({ restaurant, isFirst }: { restaurant: Restaurant; isFirst?: boolean }) {
  const { is_open: isOpen } = restaurant;
  return (
    <li className="relative flex overflow-hidden rounded-card border border-rule bg-card p-3 text-[0.9375rem] leading-snug transition-shadow duration-150 hover:shadow-lift @2xl:block @2xl:p-0">
      <FoodPhoto picture={getRestaurantPicture(restaurant)} sizes="(min-width: 64rem) 22rem, (min-width: 45rem) 45vw, 7rem" isFirst={isFirst}
        className={`w-28 shrink-0 self-start rounded-sm @2xl:w-full @2xl:rounded-none ${isOpen ? "" : "opacity-50"}`} />
      <div className="grid min-w-0 flex-1 content-start gap-1 pl-4 @2xl:p-4">
        <h3 className="text-[1.0625rem] leading-snug font-semibold wrap-any">
          <Link href={`/restaurants/${encodeURIComponent(restaurant.id)}`} className="after:absolute after:inset-0">{restaurant.name}</Link>
        </h3>
        <p>{restaurant.cuisine}<span className="text-soft">, {restaurant.veg_dish_count} of {restaurant.dish_count} dishes veg</span></p>
        <p className="flex flex-wrap gap-x-3 gap-y-1 tabular">
          <span className="inline-flex items-center gap-1"><Icon name="star" className="size-3.5" />{restaurant.rating.toFixed(1)}<span className="sr-only"> out of 5 stars</span></span>
          <span className="whitespace-nowrap">{restaurant.eta_minutes} min</span>
          <span>from {rupees(restaurant.price_from)}</span>
        </p>
        {isOpen
          ? <p className="font-semibold text-veg">Open now</p>
          : <p className="text-soft"><strong className="text-ink">Closed now.</strong> Usual hours are {hoursOf(restaurant)}.</p>}
      </div>
    </li>
  );
}
