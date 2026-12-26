"use client";

import { ErrorNote } from "@/components/ui/States";
import { CardGrid, CardGridSkeleton } from "@/features/search/CardGrid";
import { RestaurantCard } from "@/features/search/RestaurantCard";
import { api } from "@/lib/api";
import type { Profile } from "@/lib/types";
import { useLoad } from "@/lib/use-load";

const SHOWN = 12;
const MOST_CLOSED = 3;

export function NearbyRestaurants({ profile }: { profile: Profile }) {
  const { data, error, reload } = useLoad(`restaurants ${profile.city}`, () => api.findRestaurants({}));

  if (error) return <ErrorNote message={`The restaurants didn't load. ${error}`} onRetry={reload} />;
  if (!data) return <RestaurantsSkeleton />;
  if (data.length === 0) return <p>There are no restaurants in {profile.city} yet.</p>;

  const closed = data.filter((it) => !it.is_open).slice(0, MOST_CLOSED);
  const open = data.filter((it) => it.is_open).slice(0, SHOWN - closed.length);
  return <CardGrid>{[...open, ...closed].map((it) => <RestaurantCard key={it.id} restaurant={it} />)}</CardGrid>;
}

export const RestaurantsSkeleton = () => <CardGridSkeleton look="restaurant" label="Loading restaurants" />;
