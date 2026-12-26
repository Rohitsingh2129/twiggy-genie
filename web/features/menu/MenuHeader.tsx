"use client";

import type { ReactNode } from "react";
import { GenieMark } from "@/components/brand/GenieLogo";
import { FoodPhoto } from "@/components/food/FoodPhoto";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { getRestaurantPicture } from "@/lib/food";
import { rupees } from "@/lib/format";
import { closingTime, hoursOf } from "@/lib/hours";
import type { Restaurant } from "@/lib/types";
import { useGeniePanel } from "@/state/genie-panel";

export function MenuHeader({ restaurant, children }: { restaurant: Restaurant; children: ReactNode }) {
  const { open } = useGeniePanel();
  return (
    <header className="grid items-center gap-x-8 gap-y-4 @2xl:grid-cols-[18rem_minmax(0,1fr)]">
      <FoodPhoto picture={getRestaurantPicture(restaurant)} sizes="(min-width: 64rem) 18rem, 92vw" isFirst className="max-h-[28dvh] w-full rounded-card @2xl:max-h-none" />
      <div className="grid min-w-0 gap-4">
        <div>
          <h1 className="text-3xl wrap-any">{restaurant.name}</h1>
          <p className="mt-2 flex flex-wrap gap-x-4 tabular">
            <span>{restaurant.cuisine}</span>
            <span className="flex items-center gap-1"><Icon name="star" className="size-4" />{restaurant.rating.toFixed(1)}<span className="sr-only"> out of 5 stars</span></span>
            <span className="whitespace-nowrap">{restaurant.eta_minutes} min</span>
            <span>from {rupees(restaurant.price_from)}</span>
            {restaurant.is_open && <span>Open until {closingTime(restaurant)}</span>}
          </p>
        </div>
        {!restaurant.is_open && (
          <p className="flex items-start gap-2 border-l-4 border-chilli bg-danger-wash px-4 py-3">
            <Icon name="clock" className="mt-0.5 size-5" />
            <span><strong>Closed now.</strong> You can read the menu, but you can&apos;t add dishes. Usual hours are {hoursOf(restaurant)}.</span>
          </p>
        )}
        <div className="flex flex-wrap items-start gap-3">
          <Button onClick={() => open(`What suits me at ${restaurant.name}?`)}><GenieMark className="-ml-1 size-6" />Ask Genie about this restaurant</Button>
          {children}
        </div>
      </div>
    </header>
  );
}
