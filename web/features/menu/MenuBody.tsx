"use client";

import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ChoiceChip } from "@/components/ui/ChoiceChip";
import { EmptyState } from "@/components/ui/States";
import { plural } from "@/lib/format";
import type { Dish } from "@/lib/types";
import { GroupMenuButton, GroupRail } from "./GroupNav";
import { MenuDishes } from "./MenuDishes";
import { MenuSearch } from "./MenuSearch";
import { filterGroups, groupDishes, matchesName } from "./menu-groups";
import { useCurrentGroup } from "./use-current-group";

const suits = (dish: Dish) => dish.conflicts.length === 0;
const inDishes = (count: number) => plural(count, "dish", "dishes");

export function MenuBody({ dishes }: { dishes: Dish[] }) {
  const [text, setText] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [showsAll, setShowsAll] = useState(false);
  const searchBox = useRef<HTMLInputElement>(null);

  const query = text.trim();
  const matching = dishes.filter((dish) => (!vegOnly || dish.veg_type === "veg") && matchesName(dish, query));
  const shown = showsAll ? matching : matching.filter(suits);
  const unsuitable = matching.filter((dish) => !suits(dish)).length;
  const shownIds = new Set(shown.map((dish) => dish.id));

  const allGroups = useMemo(() => groupDishes(dishes), [dishes]);
  const groups = filterGroups(allGroups, (dish) => shownIds.has(dish.id));
  const { current, jumpTo } = useCurrentGroup(groups);
  const nav = { groups, current, onJump: jumpTo };

  const isFiltered = query !== "" || vegOnly;
  // Someone who eats only veg already sees only veg.
  const offersVeg = dishes.some((dish) => suits(dish) && dish.veg_type !== "veg");
  // The pressed button disappears, so the focus goes to the search box.
  const clear = () => {
    setText("");
    setVegOnly(false);
    searchBox.current?.focus();
  };

  return (
    <div className="mt-6 grid items-start gap-x-8 @3xl:grid-cols-[13rem_minmax(0,1fr)]">
      <div className="h-full @max-3xl:hidden">{groups.length > 0 && <GroupRail {...nav} />}</div>
      <div className="min-w-0 wrap-any">
        <div className="z-10 flex items-center gap-2 bg-page @max-3xl:sticky @max-3xl:top-0 @max-3xl:-mx-4 @max-3xl:px-4 @max-3xl:py-2">
          <MenuSearch text={text} onType={setText} onClear={() => { setText(""); searchBox.current?.focus(); }} inputRef={searchBox} />
          {groups.length > 1 && <GroupMenuButton {...nav} />}
        </div>
        <div className="mt-2 mb-3 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
          {offersVeg && <ChoiceChip type="checkbox" label="Veg only" checked={vegOnly} onChange={(event) => setVegOnly(event.target.checked)} />}
          <div className="flex min-w-0 items-center gap-3">
            <p role="status" className="min-w-0 leading-snug tabular">
              {isFiltered && `${shown.length ? inDishes(shown.length) : "No dishes"} found. `}
              {unsuitable > 0 && (showsAll
                ? `${inDishes(unsuitable)} below ${unsuitable === 1 ? "doesn't" : "don't"} suit you.`
                : `${inDishes(unsuitable)} hidden because ${unsuitable === 1 ? "it doesn't" : "they don't"} suit you.`)}
              {!isFiltered && unsuitable === 0 && dishes.length > 0 && `All ${inDishes(dishes.length)} suit you.`}
            </p>
            {unsuitable > 0 && (
              <Button look="quiet" aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)} className="shrink-0 px-0!">
                {showsAll ? "Hide" : "Show"}<span className="sr-only"> dishes that don&apos;t suit you</span>
              </Button>
            )}
          </div>
          {shown.length > 0 && <p className="text-[0.9375rem] text-soft @3xl:ml-auto">Photos are for illustration</p>}
        </div>
        {shown.length > 0 ? <MenuDishes groups={groups} /> : (
          <EmptyState title={emptyTitle(query, unsuitable, vegOnly)}>
            {isFiltered && <Button onClick={clear}>{vegOnly ? "Clear search and filter" : "Clear search"}</Button>}
          </EmptyState>
        )}
      </div>
    </div>
  );
}

function emptyTitle(query: string, unsuitable: number, vegOnly: boolean): string {
  const what = unsuitable > 0 ? "No dish that suits you" : "No dish here";
  if (query) return `${what} matches “${query}”`;
  if (unsuitable > 0) return "No dish here suits you";
  return vegOnly ? "No veg dish here" : "This menu has no dishes yet";
}
