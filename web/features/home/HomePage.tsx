"use client";

import { searchHref } from "@/lib/search";
import { useProfile } from "@/state/profile";
import { AskGenieCard } from "./AskGenieCard";
import { CuisineLinks } from "./CuisineLinks";
import { HomeSection } from "./HomeSection";
import { NearbyRestaurants, RestaurantsSkeleton } from "./NearbyRestaurants";
import { DishesSkeleton, SuitableDishes } from "./SuitableDishes";
import { SuitsYou } from "./SuitsYou";

export function HomePage() {
  const { profile, error } = useProfile();
  const firstName = profile?.name.trim().split(/\s+/)[0];
  // The shell offers the retry when the profile fails, and leads to the form when it has no diet.
  const waiting = error ? <p>This appears once your profile has loaded.</p> : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 lg:px-8">
      <h1 className="text-3xl wrap-any">{firstName ? `Hello, ${firstName}` : "Hello"}</h1>
      <SuitsYou profile={profile} />
      <CuisineLinks />
      <HomeSection id="suitable-dishes" title="Dishes that suit you" more={{ href: "/search", label: "See all dishes" }}>
        {profile?.diet ? <SuitableDishes profile={profile} /> : waiting ?? <DishesSkeleton />}
      </HomeSection>
      <AskGenieCard />
      <HomeSection id="nearby" title="Restaurants near you" more={{ href: searchHref({ tab: "restaurants" }), label: "See all restaurants" }}>
        {profile ? <NearbyRestaurants profile={profile} /> : waiting ?? <RestaurantsSkeleton />}
      </HomeSection>
    </div>
  );
}
