import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { rupees } from "@/lib/format";
import type { Restaurant } from "@/lib/types";
import { CuisineArt } from "./CuisineArt";
import { hoursOf } from "./hours";

export function MenuHeader({ restaurant, children }: { restaurant: Restaurant; children: ReactNode }) {
  return (
    <header className="mt-2 grid gap-x-8 gap-y-4 @2xl:grid-cols-[1fr_auto] @2xl:items-end">
      <div className="min-w-0">
        <h1 className="type-wide text-3xl font-extrabold wrap-any sm:text-5xl">{restaurant.name}</h1>
        <p className="mt-2 text-lg">{restaurant.cuisine} in {restaurant.city}{restaurant.is_open && `, open ${hoursOf(restaurant)}`}</p>
        <p className="type-ticket mt-2 flex flex-wrap gap-x-5 text-xl font-bold">
          <span className="flex items-center gap-1"><Icon name="star" className="size-4" />{restaurant.rating.toFixed(1)}<span className="sr-only"> out of 5 stars</span></span>
          <span>{restaurant.eta_minutes} min</span>
          <span>from {rupees(restaurant.price_from)}</span>
          <span>{restaurant.veg_dish_count} of {restaurant.dish_count} dishes veg</span>
        </p>
        {children && <div className="mt-4">{children}</div>}
      </div>
      <CuisineArt cuisine={restaurant.cuisine} className="size-44 @max-2xl:hidden" />
      {!restaurant.is_open && (
        <p className="flex items-start gap-2 border-l-4 border-rani bg-rani-wash px-4 py-3 @2xl:col-span-2">
          <Icon name="clock" className="mt-0.5 size-5" />
          <span><strong>Closed now.</strong> You can read the menu, but you can&apos;t add dishes. Usual hours are {hoursOf(restaurant)}.</span>
        </p>
      )}
    </header>
  );
}
