"use client";

import { ErrorNote } from "@/components/ui/States";
import { CardGrid, CardGridSkeleton } from "@/features/search/CardGrid";
import { RestaurantCard } from "@/features/search/RestaurantCard";
import type { City, Restaurant } from "@/lib/types";

const SHOWN = 6;
const MOST_CLOSED = 1;

interface NearbyRestaurantsProps {
  city: City;
  restaurants: Restaurant[] | undefined;
  error: string | undefined;
  onRetry: () => void;
}

export function NearbyRestaurants({ city, restaurants, error, onRetry }: NearbyRestaurantsProps) {
  if (error) return <ErrorNote message={`The restaurants didn't load. ${error}`} onRetry={onRetry} />;
  if (!restaurants) return <RestaurantsSkeleton />;
  if (restaurants.length === 0) return <p>There are no restaurants in {city} yet.</p>;

  const closed = restaurants.filter((it) => !it.is_open).slice(0, MOST_CLOSED);
  const open = restaurants.filter((it) => it.is_open).slice(0, SHOWN - closed.length);
  return <CardGrid>{[...open, ...closed].map((it) => <RestaurantCard key={it.id} restaurant={it} />)}</CardGrid>;
}

export const RestaurantsSkeleton = () => <CardGridSkeleton look="restaurant" label="Loading restaurants" />;
