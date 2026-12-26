import photos from "./food-photos.json";
import type { Cuisine, Dish, Restaurant } from "./types";

const DISHES: Record<string, { cuisine: string; hasPhoto: boolean }> = photos.dishes;
/** What each photo of a cuisine shows, in order. */
const CUISINES: Record<string, string[]> = photos.cuisines;

const SIZE = /\s*\((?:small|regular|medium|large|special|combo)\)$/i;

export interface FoodPicture {
  src: string | null;
  alt: string;
  /** Its drawing stands in when there is no photo. */
  cuisine: Cuisine | undefined;
}

export const getPlainName = (name: string) => name.replace(SIZE, "");
export const makeSlug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function getDishPicture(dish: Pick<Dish, "name">): FoodPicture {
  const alt = getPlainName(dish.name);
  const slug = makeSlug(alt);
  const known = DISHES[slug];
  return { src: known?.hasPhoto ? `/food/${slug}.webp` : null, alt, cuisine: known?.cuisine as Cuisine | undefined };
}

/** The same restaurant always gets the same photo. */
export function getRestaurantPicture({ id, cuisine }: Pick<Restaurant, "id" | "cuisine">): FoodPicture {
  const shown = CUISINES[cuisine] ?? [];
  // Ids go round the six cities in turn, so within a city they are six apart.
  const place = Math.floor(Number(id.replace(/\D/g, "")) / 6) % (shown.length || 1);
  const alt = shown[place];
  return { src: alt ? `/food/cuisine-${makeSlug(cuisine)}-${place + 1}.webp` : null, alt: alt ?? "", cuisine };
}

export function getCuisinePicture(cuisine: Cuisine): FoodPicture {
  return getRestaurantPicture({ id: "0", cuisine });
}
