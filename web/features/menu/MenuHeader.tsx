"use client";

import type { ReactNode } from "react";
import { CuisineArt } from "@/components/cuisine/CuisineArt";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { rupees } from "@/lib/format";
import { closingTime, hoursOf } from "@/lib/hours";
import type { Restaurant } from "@/lib/types";
import { useGeniePanel } from "@/state/genie-panel";

export function MenuHeader({ restaurant, children }: { restaurant: Restaurant; children: ReactNode }) {
  const { open } = useGeniePanel();
  return (
    <header className="grid gap-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-72 items-center gap-4">
          <CuisineArt cuisine={restaurant.cuisine} className="size-14 self-start @2xl:size-20" />
          <div className="min-w-0">
            <h1 className="type-wide text-2xl font-extrabold wrap-any @2xl:text-3xl">{restaurant.name}</h1>
            <p className="mt-1 flex flex-wrap gap-x-4 tabular">
              <span>{restaurant.cuisine}</span>
              <span className="flex items-center gap-1"><Icon name="star" className="size-4" />{restaurant.rating.toFixed(1)}<span className="sr-only"> out of 5 stars</span></span>
              <span>{restaurant.eta_minutes} min</span>
              <span>from {rupees(restaurant.price_from)}</span>
              {restaurant.is_open && <span>Open until {closingTime(restaurant)}</span>}
            </p>
          </div>
        </div>
        <Button onClick={() => open(`What suits me at ${restaurant.name}?`)}><Icon name="chat" />Ask Genie about this restaurant</Button>
      </div>
      {!restaurant.is_open && (
        <p className="flex items-start gap-2 border-l-4 border-rani bg-rani-wash px-4 py-3">
          <Icon name="clock" className="mt-0.5 size-5" />
          <span><strong>Closed now.</strong> You can read the menu, but you can&apos;t add dishes. Usual hours are {hoursOf(restaurant)}.</span>
        </p>
      )}
      {children}
    </header>
  );
}
