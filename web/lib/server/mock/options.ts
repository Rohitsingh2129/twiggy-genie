import { rupees } from "@/lib/format";
import type { Dish } from "@/lib/types";
import { findRestaurant } from "./data";

/** Ranks dishes and gives reasons by the same rules as the backend's search. */
export type SortBy = "best" | "rating" | "price" | "eta";

interface RankOptions {
  words?: string[];
  budget?: number | null;
  sortBy?: SortBy;
  limit?: number;
  /** Dishes the user has already seen. */
  exclude?: string[];
}

const SIZE = /\s*\((?:small|regular|medium|large|special|combo)\)$/i;
const groupOf = (dish: Dish) => `${dish.restaurant_id} ${dish.name.replace(SIZE, "").toLowerCase()}`;

function countMatches(dish: Dish, words: string[]): number {
  return words.filter((word) => dish.name.toLowerCase().includes(word)).length;
}

function compare(a: Dish, b: Dish, { words = [], budget = null, sortBy = "best" }: RankOptions): number {
  const keys = (dish: Dish): (number | string)[] => [
    -countMatches(dish, words),
    Number(budget !== null && dish.price > budget),
    { best: 0, rating: -dish.rating, price: dish.price, eta: dish.eta_minutes }[sortBy],
    -Math.floor(dish.rating * 2),
    dish.price,
    dish.eta_minutes,
    -findRestaurant(dish.restaurant_id)!.rating,
    dish.id,
  ];
  const left = keys(a);
  const right = keys(b);
  const place = left.findIndex((key, index) => key !== right[index]);
  if (place < 0) return 0;
  return left[place]! < right[place]! ? -1 : 1;
}

function withReasons(options: Dish[], found: Dish[], { words = [], sortBy = "best" }: RankOptions): Dish[] {
  const most = Math.max(0, ...found.map((dish) => countMatches(dish, words)));
  const rivals = found.filter((dish) => countMatches(dish, words) === most);
  const rating = Math.max(...rivals.map((dish) => dish.rating));
  const price = Math.min(...rivals.map((dish) => dish.price));
  const eta = Math.min(...rivals.map((dish) => dish.eta_minutes));
  const claims = [
    { by: "rating", isTrue: (dish: Dish) => dish.rating === rating, text: `Highest rated, ${rating}` },
    { by: "price", isTrue: (dish: Dish) => dish.price === price, text: `Cheapest, ${rupees(price)}` },
    { by: "eta", isTrue: (dish: Dish) => dish.eta_minutes === eta, text: `Fastest, ${eta} min` },
  ].sort((a, b) => Number(b.by === sortBy) - Number(a.by === sortBy));
  const isOnly = new Set(rivals.map(groupOf)).size <= 1;

  return options.map((dish) => {
    const claim = isOnly || countMatches(dish, words) < most ? undefined : claims.find((it) => it.isTrue(dish));
    if (claim) claims.splice(claims.indexOf(claim), 1);
    return { ...dish, reason: claim?.text ?? `Rated ${dish.rating}, ${rupees(dish.price)}` };
  });
}

/** Best first, with one version of each dish per restaurant. */
export function rankDishes(found: Dish[], options: RankOptions): Dish[] {
  const seen = new Set(found.filter((dish) => options.exclude?.includes(dish.id)).map(groupOf));
  const kept = [...found].sort((a, b) => compare(a, b, options)).filter((dish) => {
    const group = groupOf(dish);
    return !seen.has(group) && seen.add(group);
  });
  return withReasons(kept.slice(0, options.limit), found, options);
}
