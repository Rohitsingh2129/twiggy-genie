"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, ErrorNote, Skeleton } from "@/components/ui/States";
import { api, RequestError } from "@/lib/api";
import type { Menu } from "@/lib/types";
import { useLoad } from "@/lib/use-load";
import { MenuBody } from "./MenuBody";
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
    <div className="mx-auto max-w-6xl px-4 pt-2 pb-6 lg:px-8">
      <Link href="/search?tab=restaurants" className="inline-flex min-h-11 items-center gap-1 underline decoration-edge underline-offset-4 hover:decoration-aubergine">
        <Icon name="chevron" className="size-4 rotate-180" />All restaurants
      </Link>
      {error && <div className="mt-4"><ErrorNote message={error} onRetry={reload} /></div>}
      {data === undefined && !error && <div className="mt-6"><Skeleton lines={9} label="Loading the menu" /></div>}
      {data === null && (
        <EmptyState heading="h1" title="We couldn't find that restaurant">
          <p>It may have left Twiggy, or the link may be wrong.</p>
          <ButtonLink href="/search?tab=restaurants">See all restaurants</ButtonLink>
        </EmptyState>
      )}
      {data && (
        <>
          <MenuHeader restaurant={data.restaurant}>{groupControls}</MenuHeader>
          <MenuBody key={data.restaurant.id} dishes={data.dishes} />
        </>
      )}
    </div>
  );
}
