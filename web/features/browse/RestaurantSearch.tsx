"use client";

import { Suspense } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorNote, Skeleton } from "@/components/ui/States";
import { api, type RestaurantFilters } from "@/lib/api";
import { plural } from "@/lib/format";
import type { City, Restaurant } from "@/lib/types";
import { useLoad } from "@/lib/use-load";
import { useProfile } from "@/state/profile";
import { FilterPanel } from "./FilterPanel";
import { RestaurantList } from "./RestaurantList";
import { SearchBox } from "./SearchBox";
import { useFilters } from "./use-filters";

export function RestaurantSearch() {
  const { profile, error, reload } = useProfile();
  return (
    <div className="@container relative mx-auto max-w-5xl px-4 py-8 lg:px-8">
      {error && <ErrorNote message={error} onRetry={reload} />}
      {!profile && !error && <Skeleton lines={8} label="Loading restaurants" />}
      {profile && <Suspense><CityRestaurants city={profile.city} /></Suspense>}
    </div>
  );
}

function CityRestaurants({ city }: { city: City }) {
  const { filters, text, type, change, clearFilters, clearAll } = useFilters();
  const query: RestaurantFilters = { ...filters, city };
  const { data, error, isLoading, reload } = useLoad(JSON.stringify(query), () => api.findRestaurants(query));

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6">
        <h1 className="type-wide text-3xl font-extrabold sm:text-4xl">Restaurants in {city}</h1>
        <Link href="/profile" className="flex min-h-11 items-center underline decoration-edge underline-offset-4 hover:decoration-aubergine">Change city in your profile</Link>
      </div>
      <SearchBox text={text} onType={type} />
      <FilterPanel filters={filters} onChange={change} onClear={clearFilters} />
      <p role="status" className="border-b-2 border-aubergine pb-2 font-semibold tabular">{error ? "No results to show" : data && !isLoading ? countText(data) : "Looking for restaurants"}</p>
      {error && <div className="mt-6"><ErrorNote message={error} onRetry={reload} /></div>}
      {!data && !error && <div className="mt-6"><Skeleton lines={8} label="Loading restaurants" /></div>}
      {data?.length === 0 && (
        <EmptyState title="No restaurant matches that">
          <p>Try a shorter search, or remove a filter.</p>
          <Button onClick={clearAll}>Clear search and filters</Button>
        </EmptyState>
      )}
      {data && data.length > 0 && <div aria-busy={isLoading} className={isLoading ? "opacity-60" : undefined}><RestaurantList restaurants={data} /></div>}
    </>
  );
}

function countText(found: Restaurant[]): string {
  const open = found.filter((restaurant) => restaurant.is_open).length;
  if (!found.length) return "0 restaurants";
  return `${plural(found.length, "restaurant")}, ${open === found.length ? "all" : open} open now`;
}
