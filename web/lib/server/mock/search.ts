import { rupees } from "@/lib/format";
import type { Allergen, Dish, Profile } from "@/lib/types";
import { allergenWords, dishes, findRestaurant, fitsDiet, restaurants, toDish } from "./data";
import { rankDishes } from "./options";
import { nameMatches, type Wanted } from "./understand";

export interface SearchResult {
  /** Up to five safe matches, best first. */
  found: Dish[];
  total: number;
  /** The cheapest match when only the price limit is in the way. */
  closest: Dish | null;
  /** Matches left out because they contain something the user must avoid. */
  unsafe: Dish[];
}

export function searchDishes(profile: Profile, wanted: Wanted, exclude: string[] = []): SearchResult {
  const needs = {
    diet: wanted.jainOnly ? "jain" as const : wanted.vegOnly && profile.diet !== "jain" ? "veg" as const : profile.diet,
    allergens: [...new Set<Allergen>([...profile.allergens, ...wanted.avoid])],
  };
  const matches = dishes.filter((raw) => {
    const restaurant = findRestaurant(raw.restaurant_id)!;
    return restaurant.city === profile.city
      && (restaurant.is_open || wanted.restaurantId === restaurant.id)
      && (!wanted.restaurantId || wanted.restaurantId === restaurant.id)
      && (wanted.keywords.length === 0 || nameMatches(raw.name, wanted.keywords))
      && (!wanted.cuisine || wanted.keywords.length > 0 || restaurant.cuisine === wanted.cuisine)
      && (!wanted.spicy || raw.spice_level >= 3);
  }).map((raw) => toDish(raw, needs)).filter((dish) => !wanted.maxEta || dish.eta_minutes <= wanted.maxEta);

  const safe = matches.filter((dish) => dish.conflicts.length === 0);
  const affordable = safe.filter((dish) => !wanted.maxPrice || dish.price <= wanted.maxPrice);
  const cheapest = affordable.length ? undefined : rankDishes(safe, { sortBy: "price", limit: 1 })[0];
  return {
    found: rankDishes(affordable, { words: wanted.keywords, budget: profile.default_budget, sortBy: wanted.sortBy, limit: 5, exclude }),
    total: affordable.length,
    closest: cheapest ? { ...cheapest, reason: `${rupees(cheapest.price - wanted.maxPrice!)} over ${rupees(wanted.maxPrice!)}` } : null,
    unsafe: matches.filter((dish) => dish.conflicts.length > 0),
  };
}

/** Replies to offer when the request is too vague: cuisines open in this city
 *  that have something for this diet. */
export function cuisineOptions(profile: Profile): string[] {
  const open = restaurants.filter((it) => it.city === profile.city && it.is_open
    && dishes.some((dish) => dish.restaurant_id === it.id && fitsDiet(dish, profile)));
  return [...new Set(open.map((it) => it.cuisine as string))].slice(0, 3).concat("Surprise me");
}

/** "spicy veg dishes under ₹300", used in the tool trace. */
export function describeSearch(wanted: Wanted): string {
  return [
    wanted.spicy && "spicy",
    wanted.jainOnly ? "Jain" : wanted.vegOnly && "veg",
    wanted.keywords.join(" ") || wanted.cuisine,
    "dishes",
    wanted.avoid.length > 0 && `without ${allergenWords(wanted.avoid)}`,
    wanted.maxPrice && `under ${rupees(wanted.maxPrice)}`,
    wanted.maxEta && `within ${wanted.maxEta} minutes`,
  ].filter(Boolean).join(" ");
}
