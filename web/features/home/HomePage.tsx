"use client";

import { api } from "@/lib/api";
import { searchHref } from "@/lib/search";
import { useLoad } from "@/lib/use-load";
import { useProfile } from "@/state/profile";
import { AskGenieCard } from "./AskGenieCard";
import { CuisineLinks } from "./CuisineLinks";
import { DishStrip } from "./DishStrip";
import { HomeSection } from "./HomeSection";
import { NearbyRestaurants, RestaurantsSkeleton } from "./NearbyRestaurants";
import { DishesSkeleton, SuitableDishes } from "./SuitableDishes";
import { SuitsYou } from "./SuitsYou";
import { useHomeDishes } from "./use-home-dishes";

export function HomePage() {
  const { profile, error } = useProfile();
  const city = profile?.city;
  const nearby = useLoad(`restaurants ${city}`, async () => (city ? api.findRestaurants({}) : undefined));
  const dishes = useHomeDishes(profile);
  const firstName = profile?.name.trim().split(/\s+/)[0];
  // The shell offers the retry when the profile fails, and leads to the form when it has no diet.
  const waiting = error ? <p>This appears once your profile has loaded.</p> : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 lg:px-8 lg:py-8">
      <h1 className="text-3xl wrap-any">{firstName ? `Hello, ${firstName}` : "Hello"}</h1>
      <SuitsYou profile={profile} />
      <CuisineLinks restaurants={nearby.data} hasFailed={Boolean(error ?? nearby.error)} />
      <HomeSection id="suitable-dishes" title="Dishes that suit you" more={{ href: "/search", what: "dishes" }}>
        {profile?.diet
          ? <SuitableDishes city={profile.city} dishes={dishes.suitable} error={dishes.error} onRetry={dishes.reload} />
          : waiting ?? <DishesSkeleton />}
      </HomeSection>
      <AskGenieCard />
      <HomeSection id="nearby" title="Restaurants near you" more={{ href: searchHref({ tab: "restaurants" }), what: "restaurants" }}>
        {city ? <NearbyRestaurants city={city} restaurants={nearby.data} error={nearby.error} onRetry={nearby.reload} /> : waiting ?? <RestaurantsSkeleton />}
      </HomeSection>
      {dishes.rows && (
        <>
          <DishStrip id="under-200" title="Under ₹200" dishes={dishes.rows.under200} />
          <DishStrip id="fastest" title="Fastest" dishes={dishes.rows.fastest} />
        </>
      )}
    </div>
  );
}
