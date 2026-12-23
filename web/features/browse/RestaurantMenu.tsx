"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ChoiceChip } from "@/components/ui/ChoiceChip";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, ErrorNote, Skeleton } from "@/components/ui/States";
import { api, RequestError } from "@/lib/api";
import type { Dish, Menu } from "@/lib/types";
import { useLoad } from "@/lib/use-load";
import { MenuDishes } from "./MenuDishes";
import { MenuHeader } from "./MenuHeader";

/** Null means the restaurant doesn't exist, which needs its own page state. */
async function loadMenu(restaurantId: string): Promise<Menu | null> {
  try {
    return await api.getMenu(restaurantId);
  } catch (error) {
    if (error instanceof RequestError && error.status === 404) return null;
    throw error;
  }
}

export function RestaurantMenu({ restaurantId, groupControls }: { restaurantId: string; groupControls: ReactNode }) {
  const { data, error, reload } = useLoad(restaurantId, () => loadMenu(restaurantId));

  return (
    <div className="@container relative mx-auto max-w-5xl px-4 py-4 lg:px-8">
      <Link href="/restaurants" className="inline-flex min-h-11 items-center gap-1 underline decoration-edge underline-offset-4 hover:decoration-aubergine">
        <Icon name="chevron" className="size-4 rotate-180" />All restaurants
      </Link>
      {error && <div className="mt-4"><ErrorNote message={error} onRetry={reload} /></div>}
      {data === undefined && !error && <div className="mt-6"><Skeleton lines={9} label="Loading the menu" /></div>}
      {data === null && (
        <EmptyState heading="h1" title="We couldn't find that restaurant">
          <p>It may have left Twiggy, or the link may be wrong.</p>
          <ButtonLink href="/restaurants">See all restaurants</ButtonLink>
        </EmptyState>
      )}
      {data && (
        <>
          <MenuHeader restaurant={data.restaurant}>{groupControls}</MenuHeader>
          <FilteredDishes key={data.restaurant.id} dishes={data.dishes} />
        </>
      )}
    </div>
  );
}

function FilteredDishes({ dishes }: { dishes: Dish[] }) {
  const [suitsMe, setSuitsMe] = useState(true);
  const [vegOnly, setVegOnly] = useState(false);
  const candidates = dishes.filter((dish) => !vegOnly || dish.veg_type === "veg");
  const suitable = candidates.filter((dish) => dish.conflicts.length === 0);
  const shown = suitsMe ? suitable : candidates;
  const unsuitable = candidates.length - suitable.length;

  const showAll = () => { setSuitsMe(false); setVegOnly(false); };

  return (
    <>
      <fieldset className="mt-6 flex flex-wrap items-center gap-2 border-b-2 border-aubergine pb-4">
        <legend className="sr-only">Menu filters</legend>
        <ChoiceChip type="checkbox" label="Suits me" checked={suitsMe} onChange={(event) => setSuitsMe(event.target.checked)} />
        <ChoiceChip type="checkbox" label="Veg only" checked={vegOnly} onChange={(event) => setVegOnly(event.target.checked)} />
        <p role="status" className="ml-1 min-w-60 flex-1 tabular">{countText(shown.length, dishes.length, unsuitable, suitsMe)}</p>
      </fieldset>
      {shown.length > 0 ? <MenuDishes dishes={shown} /> : (
        <EmptyState title="No dish here fits those filters">
          <Button onClick={showAll}>Show all {dishes.length} dishes</Button>
        </EmptyState>
      )}
    </>
  );
}

function countText(shown: number, total: number, unsuitable: number, suitsMe: boolean): string {
  const count = shown === total ? `All ${total} dishes shown.` : `${shown} of ${total} dishes shown.`;
  if (unsuitable === 0) return `${count} They all suit your diet and allergies.`;
  if (suitsMe) return `${count} ${unsuitable} hidden because they clash with your diet or allergies.`;
  return `${count} ${unsuitable} clash with your diet or allergies, and say why.`;
}
