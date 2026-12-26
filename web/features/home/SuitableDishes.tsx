"use client";

import { AddControl } from "@/components/AddControl";
import { DishRow } from "@/components/DishRow";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState, ErrorNote } from "@/components/ui/States";
import { CardGrid, CardGridSkeleton } from "@/features/search/CardGrid";
import { needsKey } from "@/features/search/results";
import { api } from "@/lib/api";
import { searchHref } from "@/lib/search";
import type { Profile } from "@/lib/types";
import { useLoad } from "@/lib/use-load";
import { pickVaried } from "./varied";

const SHOWN = 12;
const LOADED = 60;

/** Only for a profile with a diet: the server refuses to choose without one. */
export function SuitableDishes({ profile }: { profile: Profile }) {
  const { data, error, reload } = useLoad(`dishes ${needsKey(profile)}`, () => api.findDishes({ limit: LOADED }));

  if (error) return <ErrorNote message={`These dishes didn't load. ${error}`} onRetry={reload} />;
  if (!data) return <DishesSkeleton />;
  if (data.length === 0) {
    return (
      <EmptyState title="Nothing suits you right now">
        <p>No open restaurant in {profile.city} has a dish that fits your diet and allergies.</p>
        <ButtonLink href={searchHref({ tab: "restaurants" })}>See all restaurants</ButtonLink>
      </EmptyState>
    );
  }
  return (
    <CardGrid className="@max-2xl:[&>li:nth-child(n+10)]:hidden">
      {pickVaried(data, SHOWN).map((dish) => <DishRow key={dish.id} dish={dish} look="card" action={<AddControl dish={dish} />} />)}
    </CardGrid>
  );
}

export const DishesSkeleton = () => <CardGridSkeleton look="dish" count={9} label="Loading dishes that suit you" />;
