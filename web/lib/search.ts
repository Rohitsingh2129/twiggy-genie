import type { DishFilters, RestaurantFilters } from "./api";
import { CUISINES, type Cuisine } from "./types";

export const TABS = ["dishes", "restaurants"] as const;
export type Tab = (typeof TABS)[number];

export const FLAGS = ["open", "veg", "jain", "rated", "quick", "cheap", "mild"] as const;
export type Flag = (typeof FLAGS)[number];
export const FLAG_LABEL: Record<Flag, string> = {
  open: "Open now", veg: "Veg", jain: "Jain", rated: "Rating 4+", quick: "Under 30 min", cheap: "Under ₹300", mild: "Not spicy",
};

export interface Search {
  tab: Tab;
  q: string;
  cuisine: Cuisine | null;
  flags: Flag[];
}
export const EMPTY_SEARCH: Search = { tab: "dishes", q: "", cuisine: null, flags: [] };

/** Anyone can edit the address, so only values we know are used. */
export function readSearch(params: URLSearchParams): Search {
  const wanted = (params.get("filters") ?? "").split(",");
  return {
    tab: TABS.find((tab) => tab === params.get("tab")) ?? "dishes",
    q: (params.get("q") ?? "").trim().slice(0, 100),
    cuisine: CUISINES.find((cuisine) => cuisine === params.get("cuisine")) ?? null,
    flags: FLAGS.filter((flag) => wanted.includes(flag)),
  };
}

/** The address of a search page. Anything left out is empty. */
export function searchHref(search: Partial<Search>): string {
  const { tab, q, cuisine, flags } = { ...EMPTY_SEARCH, ...search };
  const params = new URLSearchParams();
  if (tab !== "dishes") params.set("tab", tab);
  if (q.trim()) params.set("q", q.trim());
  if (cuisine) params.set("cuisine", cuisine);
  if (flags.length) params.set("filters", FLAGS.filter((flag) => flags.includes(flag)).join(","));
  return params.size ? `/search?${params}` : "/search";
}

const shared = ({ q, cuisine, flags }: Search) => ({
  q: q || undefined,
  cuisine: cuisine ?? undefined,
  veg: flags.includes("veg"),
  jain: flags.includes("jain"),
  max_price: flags.includes("cheap") ? 300 : undefined,
  max_spice: flags.includes("mild") ? 1 : undefined,
  min_rating: flags.includes("rated") ? 4 : undefined,
  max_eta: flags.includes("quick") ? 30 : undefined,
});

/** Dishes only ever come from open restaurants, so "open" changes nothing here. */
export const toDishFilters = (search: Search): DishFilters => ({ ...shared(search), limit: 60 });
export const toRestaurantFilters = (search: Search): RestaurantFilters => ({ ...shared(search), open_now: search.flags.includes("open") });
