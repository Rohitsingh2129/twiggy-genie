import { getPlainName } from "@/lib/food";
import type { Dish } from "@/lib/types";

const MOST_PER_RESTAURANT = 2;

/** "Idli Sambar (Combo)" and "Idli Sambar (Large)" are the same dish here. */
const nameOf = (dish: Dish) => getPlainName(dish.name).trim().toLowerCase();

/** Picks different dishes from different restaurants, keeping the server's order.
 *  Those in `shown` are used again only when there are too few others. */
export function pickVaried(dishes: Dish[], count: number, shown: Dish[] = []): Dish[] {
  const shownNames = new Set(shown.map(nameOf));
  const picked: Dish[] = [];
  const isNew = (dish: Dish) =>
    picked.every((it) => nameOf(it) !== nameOf(dish))
    && picked.filter((it) => it.restaurant_id === dish.restaurant_id).length < MOST_PER_RESTAURANT;

  for (const canRepeat of [false, true]) {
    for (const dish of dishes) {
      if (picked.length < count && (canRepeat || !shownNames.has(nameOf(dish))) && isNew(dish)) picked.push(dish);
    }
  }
  return dishes.filter((dish) => picked.includes(dish));
}
