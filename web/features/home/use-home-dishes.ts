"use client";

import { needsKey } from "@/features/search/results";
import { api, type DishFilters } from "@/lib/api";
import type { Profile } from "@/lib/types";
import { useLoad } from "@/lib/use-load";
import { pickVaried } from "./varied";

const LOADED = 60;
const SUITABLE_SHOWN = 6;
const ROW_SHOWN = 4;

function useDishes(profile: Profile | undefined, filters: DishFilters) {
  // The server refuses to choose for someone without a diet.
  const needs = profile?.diet ? needsKey(profile) : null;
  return useLoad(`dishes ${needs} ${JSON.stringify(filters)}`, async () => (needs ? api.findDishes({ ...filters, limit: LOADED }) : undefined));
}

const isSettled = ({ data, error }: ReturnType<typeof useDishes>) => data !== undefined || error !== undefined;

/** The dishes on the home page, picked together so that no row repeats another.
 *  Few dishes are cheap, so that row chooses before the first one does. */
export function useHomeDishes(profile: Profile | undefined) {
  const best = useDishes(profile, {});
  const cheap = useDishes(profile, { max_price: 199 });
  const fast = useDishes(profile, { sort_by: "eta" });

  const under200 = pickVaried(cheap.data ?? [], ROW_SHOWN, pickVaried(best.data ?? [], SUITABLE_SHOWN));
  const suitable = pickVaried(best.data ?? [], SUITABLE_SHOWN, under200);
  const fastest = pickVaried(fast.data ?? [], ROW_SHOWN, [...suitable, ...under200]);

  // Shown any earlier, a dish could still move to another row.
  const isReady = isSettled(best) && isSettled(cheap);
  return {
    suitable: isReady ? suitable : undefined,
    rows: isReady && isSettled(fast) ? { under200, fastest } : null,
    error: best.error,
    reload: best.reload,
  };
}
