import { rupees } from "@/lib/format";
import type { Allergen, Dish, Profile } from "@/lib/types";
import { allergenWords, dishes, findRestaurant, fitsDiet, restaurants, toDish } from "./data";
import { nameMatches, type Wanted } from "./understand";

export interface SearchResult {
  /** Best safe matches, at most one per restaurant and dish. */
  found: Dish[];
  total: number;
  /** Matches left out because they contain something the user must avoid. */
  unsafe: Dish[];
}

export function searchDishes(profile: Profile, wanted: Wanted): SearchResult {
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
      && (!wanted.maxPrice || raw.price <= wanted.maxPrice)
      && (!wanted.spicy || raw.spice_level >= 3);
  }).map((raw) => toDish(raw, needs)).filter((dish) => !wanted.maxEta || dish.eta_minutes <= wanted.maxEta);

  const safe = matches.filter((dish) => dish.conflicts.length === 0).sort((a, b) => b.rating - a.rating);
  const seen = new Set<string>();
  const varied = safe.filter((dish) => {
    const key = dish.name.replace(/ \(.*\)$/, "") + (wanted.restaurantId ? "" : dish.restaurant_id);
    return !seen.has(key) && seen.add(key);
  });
  return { found: varied.slice(0, 5), total: safe.length, unsafe: matches.filter((dish) => dish.conflicts.length > 0) };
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
