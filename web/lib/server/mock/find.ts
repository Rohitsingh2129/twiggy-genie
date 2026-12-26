import type { Dish, Profile, Restaurant } from "@/lib/types";
import { dishes, findRestaurant, fitsDiet, restaurants, toDish, type RawDish } from "./data";
import { Failure } from "./failure";
import { rankDishes, type SortBy } from "./options";

const readNumber = (query: URLSearchParams, name: string) => (query.get(name) ? Number(query.get(name)) : null);
const isAtMost = (value: number, most: number | null) => most === null || value <= most;
const isAtLeast = (value: number, least: number | null) => least === null || value >= least;

/** Every word has to start a word of the name. */
function matches(name: string, words: string | null): boolean {
  const parts = name.toLowerCase().split(/[^a-z0-9]+/);
  return (words ?? "").toLowerCase().split(/\s+/).filter(Boolean).every((word) => parts.some((part) => part.startsWith(word)));
}

const isJain = (dish: RawDish) => fitsDiet(dish, { diet: "jain", allergens: [] });

export function findDishes(profile: Profile, query: URLSearchParams): Dish[] {
  if (!profile.diet) throw new Failure(422, "diet_missing", "Choose what you eat in your profile first.");
  const number = (name: string) => readNumber(query, name);
  const found = dishes
    .filter((dish) => {
      const restaurant = findRestaurant(dish.restaurant_id)!;
      return restaurant.city === profile.city && restaurant.is_open
        && (!query.get("cuisine") || restaurant.cuisine === query.get("cuisine"))
        && matches(`${dish.name} ${restaurant.name} ${restaurant.cuisine}`, query.get("q"))
        && (query.get("veg") !== "true" || dish.veg_type === "veg")
        && (query.get("jain") !== "true" || isJain(dish))
        && isAtMost(dish.price, number("max_price"))
        && isAtMost(dish.spice_level, number("max_spice")) && isAtLeast(dish.spice_level, number("min_spice"))
        && isAtLeast(dish.rating, number("min_rating")) && isAtLeast(restaurant.rating, number("min_restaurant_rating"));
    })
    .map((dish) => toDish(dish, profile))
    .filter((dish) => dish.conflicts.length === 0 && isAtMost(dish.eta_minutes, number("max_eta")));
  return rankDishes(found, {
    words: (query.get("q") ?? "").toLowerCase().split(/\s+/).filter(Boolean),
    budget: profile.default_budget,
    sortBy: (query.get("sort_by") ?? "best") as SortBy,
    limit: number("limit") ?? 20,
  });
}

export function searchRestaurants(profile: Profile, query: URLSearchParams): Restaurant[] {
  const number = (name: string) => readNumber(query, name);
  const has = (restaurant: Restaurant, test: (dish: RawDish) => boolean) => dishes.some((dish) => dish.restaurant_id === restaurant.id && test(dish));
  const maxSpice = number("max_spice");
  return restaurants
    .filter((it) => it.city === (query.get("city") || profile.city))
    .filter((it) => matches(it.name, query.get("q")) || has(it, (dish) => matches(dish.name, query.get("q"))))
    .filter((it) => !query.get("cuisine") || it.cuisine === query.get("cuisine"))
    .filter((it) => query.get("veg") !== "true" || it.veg_dish_count / it.dish_count >= 0.8)
    .filter((it) => query.get("jain") !== "true" || has(it, isJain))
    .filter((it) => maxSpice === null || has(it, (dish) => dish.spice_level <= maxSpice))
    .filter((it) => query.get("open_now") !== "true" || it.is_open)
    .filter((it) => isAtMost(it.price_from, number("max_price")) && isAtLeast(it.rating, number("min_rating")) && isAtMost(it.eta_minutes, number("max_eta")))
    .sort((a, b) => Number(b.is_open) - Number(a.is_open) || b.rating - a.rating);
}
