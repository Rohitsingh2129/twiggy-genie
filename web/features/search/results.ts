import { api } from "@/lib/api";
import { plural } from "@/lib/format";
import { EMPTY_SEARCH, FLAG_LABEL, toDishFilters, toRestaurantFilters, type Search, type Tab } from "@/lib/search";
import type { Profile } from "@/lib/types";

const MOST_DISHES = toDishFilters(EMPTY_SEARCH).limit;

/** At the server's limit there may be more, so the exact number isn't known. */
const isCutOff = (tab: Tab, count: number) => tab === "dishes" && count === MOST_DISHES;
export const shortCount = (tab: Tab, count: number) => (isCutOff(tab, count) ? `${count}+` : String(count));
export function countInWords(tab: Tab, count: number): string {
  if (isCutOff(tab, count)) return `${count} or more dishes`;
  return tab === "dishes" ? plural(count, "dish", "dishes") : plural(count, "restaurant");
}

/** The server filters by these, so results are loaded again when they change. */
export const needsKey = ({ city, diet, allergens }: Profile) => [city, diet, ...allergens].join();

export async function countResults(search: Search): Promise<number> {
  const found = search.tab === "dishes" ? api.findDishes(toDishFilters(search)) : api.findRestaurants(toRestaurantFilters(search));
  return (await found).length;
}

export interface Removal { label: string; changes: Partial<Search> }

/** Each active filter that has an effect on this tab, with the change that removes only it. */
export const removals = ({ tab, cuisine, flags }: Search): Removal[] => [
  ...(cuisine ? [{ label: cuisine, changes: { cuisine: null } }] : []),
  ...flags.filter((flag) => tab === "restaurants" || flag !== "open")
    .map((flag) => ({ label: FLAG_LABEL[flag], changes: { flags: flags.filter((it) => it !== flag) } })),
];
