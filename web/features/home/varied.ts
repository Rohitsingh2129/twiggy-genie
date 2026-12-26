import type { Dish } from "@/lib/types";

const MOST_PER_RESTAURANT = 2;

/** "Idli Sambar (Combo)" and "Idli Sambar (Large)" are the same dish here. */
const plainName = (dish: Dish) => dish.name.replace(/\s*\([^)]*\)/g, "").trim().toLowerCase();

/** Picks different dishes from different restaurants, keeping the server's order.
 *  Only if that isn't enough, the same dish from another restaurant. */
export function pickVaried(dishes: Dish[], count: number): Dish[] {
  const picked: Dish[] = [];
  const isNew = (dish: Dish) =>
    picked.every((it) => plainName(it) !== plainName(dish))
    && picked.filter((it) => it.restaurant_id === dish.restaurant_id).length < MOST_PER_RESTAURANT;
  const isNewThere = (dish: Dish) =>
    picked.every((it) => it.restaurant_id !== dish.restaurant_id || plainName(it) !== plainName(dish));

  for (const fits of [isNew, isNewThere]) {
    for (const dish of dishes) if (picked.length < count && fits(dish)) picked.push(dish);
  }
  return picked;
}
