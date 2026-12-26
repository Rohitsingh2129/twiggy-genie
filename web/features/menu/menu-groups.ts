import type { Dish } from "@/lib/types";

export interface DishGroup {
  /** Also the id of its section on the page. */
  id: string;
  name: string;
  dishes: Dish[];
}

/** "Idli Sambar (Large)" belongs under "Idli Sambar". */
const baseName = (name: string) => name.replace(/(\s*\([^)]*\))+$/, "") || name;

const suitsFirst = (a: Dish, b: Dish) =>
  Number(a.conflicts.length > 0) - Number(b.conflicts.length > 0) || a.price - b.price || a.name.localeCompare(b.name);

/** The menu has no sections of its own, so the versions of one dish make a group. */
export function groupDishes(dishes: Dish[]): DishGroup[] {
  const byName = new Map<string, Dish[]>();
  for (const dish of dishes) {
    const name = baseName(dish.name);
    byName.set(name, [...(byName.get(name) ?? []), dish]);
  }
  return [...byName].map(([name, versions], index) => ({ id: `dish-group-${index}`, name, dishes: versions.sort(suitsFirst) }));
}

export const filterGroups = (groups: DishGroup[], passes: (dish: Dish) => boolean): DishGroup[] =>
  groups.map((group) => ({ ...group, dishes: group.dishes.filter(passes) })).filter((group) => group.dishes.length > 0);

/** Every typed word has to be somewhere in the name, in any order. */
export function matchesName(dish: Dish, query: string): boolean {
  const name = dish.name.toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => name.includes(word));
}
