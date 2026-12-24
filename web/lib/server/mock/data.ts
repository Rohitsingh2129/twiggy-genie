import { readFileSync } from "node:fs";
import path from "node:path";
import type { Allergen, City, Cuisine, Diet, Dish, Profile, Restaurant, VegType } from "@/lib/types";

interface RawRestaurant {
  id: string; name: string; city: City; cuisine: Cuisine; rating: number;
  open_hours: string; is_open: boolean; price_band: number;
}
export interface RawDish {
  id: string; restaurant_id: string; name: string; veg_type: VegType; jain_friendly: boolean;
  spice_level: number; allergens: Allergen[]; price: number; prep_minutes: number; rating: number;
}

function read<T>(file: string): T {
  return JSON.parse(readFileSync(path.join(process.cwd(), "..", "data", file), "utf8")) as T;
}

const rawRestaurants = read<RawRestaurant[]>("restaurants.json");
export const dishes = read<RawDish[]>("dishes.json");
const dishById = new Map(dishes.map((dish) => [dish.id, dish]));

/** Steady made-up travel time, because the dataset has none. */
const travelMinutes = (id: string) => 10 + ((Number(id.slice(1)) * 7) % 16);

// Fields are picked by name so the untrusted description never leaves this file.
export const restaurants: Restaurant[] = rawRestaurants.map((raw) => {
  const menu = dishes.filter((dish) => dish.restaurant_id === raw.id);
  const averagePrep = menu.reduce((sum, dish) => sum + dish.prep_minutes, 0) / menu.length;
  const [opens_at = "", closes_at = ""] = raw.open_hours.split("-");
  return {
    id: raw.id, name: raw.name, city: raw.city, cuisine: raw.cuisine, rating: raw.rating,
    is_open: raw.is_open, opens_at, closes_at, price_band: raw.price_band,
    price_from: Math.min(...menu.map((dish) => dish.price)),
    eta_minutes: Math.round(averagePrep + travelMinutes(raw.id)),
    veg_dish_count: menu.filter((dish) => dish.veg_type === "veg").length,
    dish_count: menu.length,
  };
});
const restaurantById = new Map(restaurants.map((restaurant) => [restaurant.id, restaurant]));

export const findDish = (id: string) => dishById.get(id);
export const findRestaurant = (id: string) => restaurantById.get(id);

const DIET_ALLOWS: Record<Diet, (dish: RawDish) => boolean> = {
  veg: (dish) => dish.veg_type === "veg",
  jain: (dish) => dish.veg_type === "veg" && dish.jain_friendly,
  eggetarian: (dish) => dish.veg_type !== "nonveg",
  nonveg: () => true,
};
const DIET_NAME: Record<Diet, string> = { veg: "vegetarian", jain: "Jain", eggetarian: "eggetarian", nonveg: "non-veg" };

export const allergenWords = (allergens: Allergen[]) =>
  allergens.map((allergen) => allergen.replace("_", " ")).join(" and ");

type Needs = Pick<Profile, "diet" | "allergens">;

/** Until a diet is chosen, no dish counts as suitable. */
export const fitsDiet = (dish: RawDish, needs: Needs) => needs.diet !== null && DIET_ALLOWS[needs.diet](dish);
export const clashingAllergens = (dish: RawDish, needs: Needs) =>
  dish.allergens.filter((allergen) => needs.allergens.includes(allergen));

export function conflictsFor(dish: RawDish, needs: Needs): string[] {
  const clashes = clashingAllergens(dish, needs);
  return [
    ...(clashes.length ? [`Contains ${allergenWords(clashes)}`] : []),
    ...(fitsDiet(dish, needs) ? [] : [needs.diet ? `Not ${DIET_NAME[needs.diet]}` : "Choose what you eat in your profile first"]),
  ];
}

export function toDish(raw: RawDish, needs: Needs): Dish {
  const restaurant = restaurantById.get(raw.restaurant_id)!;
  return {
    id: raw.id, restaurant_id: raw.restaurant_id, restaurant_name: restaurant.name, name: raw.name,
    veg_type: raw.veg_type, jain_friendly: raw.jain_friendly, spice_level: raw.spice_level,
    allergens: raw.allergens, price: raw.price, rating: raw.rating,
    eta_minutes: raw.prep_minutes + travelMinutes(raw.restaurant_id),
    available: restaurant.is_open,
    conflicts: conflictsFor(raw, needs),
  };
}
