"use client";

import { useEffect, useRef } from "react";
import { AddControl } from "@/components/AddControl";
import { DishRow } from "@/components/DishRow";
import { ErrorNote } from "@/components/ui/States";
import { api } from "@/lib/api";
import { toDishFilters, toRestaurantFilters, type Search } from "@/lib/search";
import type { Dish, Profile, Restaurant } from "@/lib/types";
import { useLoad } from "@/lib/use-load";
import { useNotices } from "@/state/notices";
import { useProfile } from "@/state/profile";
import { useSearch } from "@/state/search";
import { CardGrid, CardGridSkeleton } from "./CardGrid";
import { FilterBar } from "./FilterBar";
import { NoResults } from "./NoResults";
import { RestaurantCard } from "./RestaurantCard";
import { countInWords, needsKey } from "./results";
import { PANEL_ID, ResultTabs, tabId } from "./ResultTabs";

const FIRST_ROW = 3;

export function SearchPage() {
  const { search, change } = useSearch();
  const { profile, error } = useProfile();

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 lg:px-8">
      <h1 className="text-3xl wrap-any">{search.q ? `Results for “${search.q}”` : search.cuisine ?? "Search"}</h1>
      <FilterBar search={search} onChange={change} />
      {/* The shell offers the retry when the profile fails, and leads to the form when it has no diet. */}
      {profile?.diet ? <Results profile={profile} search={search} onChange={change} /> : (
        <div className="mt-6">
          {error ? <p>Results appear here once your profile has loaded.</p> : <CardGridSkeleton look="dish" label="Loading your profile" />}
        </div>
      )}
    </div>
  );
}

function Results({ profile, search, onChange }: { profile: Profile; search: Search; onChange: (changes: Partial<Search>) => void }) {
  const { tab } = search;
  const { announce } = useNotices();
  const panel = useRef<HTMLDivElement>(null);
  const dishFilters = toDishFilters(search);
  const restaurantFilters = toRestaurantFilters(search);
  const dishes = useLoad(needsKey(profile) + JSON.stringify(dishFilters), () => api.findDishes(dishFilters));
  const restaurants = useLoad(needsKey(profile) + JSON.stringify(restaurantFilters), () => api.findRestaurants(restaurantFilters));

  const shown = tab === "dishes" ? dishes : restaurants;
  const other = tab === "dishes" ? restaurants : dishes;
  const known = (list: typeof dishes | typeof restaurants) => (list.isLoading ? undefined : list.data?.length);
  const count = known(shown);
  const countText = count === undefined ? null : count === 0 ? `No ${tab} found` : `${countInWords(tab, count)}${tab === "dishes" ? ` that ${count === 1 ? "suits" : "suit"} you` : ` in ${profile.city}`}`;

  // `data` is here so that a new list with the same count is announced too.
  useEffect(() => { if (countText) announce(`${countText}.`); }, [countText, shown.data, announce]);

  const changeFromPanel = (changes: Partial<Search>) => { onChange(changes); panel.current?.focus(); };
  const hasOldResults = Boolean(shown.data?.length);

  return (
    <>
      <ResultTabs active={tab} counts={{ dishes: known(dishes), restaurants: known(restaurants) }} onOpen={(next) => onChange({ tab: next })} />
      <div ref={panel} role="tabpanel" id={PANEL_ID} aria-labelledby={tabId(tab)} tabIndex={-1} aria-busy={shown.isLoading} className="pt-4">
        {count !== 0 && <h2 className="mb-4 min-h-6 text-[1.0625rem] leading-normal font-normal text-soft tabular">{countText ?? (shown.error ? "Results" : "Loading results")}</h2>}
        {shown.error && <div className="mb-4"><ErrorNote message={shown.error} onRetry={shown.reload} /></div>}
        {shown.isLoading && !hasOldResults && <CardGridSkeleton look={tab === "dishes" ? "dish" : "restaurant"} label={`Loading ${tab}`} />}
        {hasOldResults && (
          <div className={`transition-opacity ${shown.isLoading ? "opacity-50" : ""}`}>
            {tab === "dishes" ? <DishResults dishes={dishes.data!} /> : <RestaurantResults restaurants={restaurants.data!} />}
          </div>
        )}
        {count === 0 && <NoResults key={JSON.stringify(search)} search={search} otherCount={known(other)} onChange={changeFromPanel} />}
      </div>
    </>
  );
}

function DishResults({ dishes }: { dishes: Dish[] }) {
  return <CardGrid>{dishes.map((dish) => <DishRow key={dish.id} dish={dish} look="card" action={<AddControl dish={dish} />} />)}</CardGrid>;
}

function RestaurantResults({ restaurants }: { restaurants: Restaurant[] }) {
  const open = restaurants.filter((it) => it.is_open);
  const closed = restaurants.filter((it) => !it.is_open);
  return (
    <>
      {open.length > 0 && <CardGrid>{open.map((it, index) => <RestaurantCard key={it.id} restaurant={it} isFirst={index < FIRST_ROW} />)}</CardGrid>}
      {closed.length > 0 && (
        <>
          <h2 className={`mb-4 text-xl ${open.length ? "mt-8" : ""}`}>Closed now</h2>
          <CardGrid>{closed.map((it) => <RestaurantCard key={it.id} restaurant={it} />)}</CardGrid>
        </>
      )}
    </>
  );
}
