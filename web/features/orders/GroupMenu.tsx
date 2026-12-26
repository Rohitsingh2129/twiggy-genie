"use client";

import { DishRow } from "@/components/DishRow";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ErrorNote, Skeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import { plural, rupees } from "@/lib/format";
import type { Dish, GroupMember } from "@/lib/types";
import { useLoad } from "@/lib/use-load";
import { needsInWords } from "./order-words";

interface GroupMenuProps {
  code: string;
  me: GroupMember;
  onAdd: (dish: Dish) => void;
}

export function GroupMenu({ code, me, onAdd }: GroupMenuProps) {
  // The member id is in the key because the conflicts depend on the person.
  const { data: menu, error, reload } = useLoad(`group-menu-${code}-${me.id}`, () => api.getGroupMenu(code));
  if (error) return <ErrorNote message={error} onRetry={reload} />;
  if (!menu) return <Skeleton lines={10} label="Loading the menu" />;

  // By name, so sizes of the same dish sit together.
  const dishes = [...menu.dishes].sort((a, b) => a.name.localeCompare(b.name));
  const suitable = dishes.filter((dish) => !dish.conflicts.length);
  const unsuitable = dishes.filter((dish) => dish.conflicts.length);
  const rows = (list: Dish[]) => (
    <ul className="mt-3 rounded-card border border-rule bg-card px-4">
      {list.map((dish) => <DishRow key={dish.id} dish={dish} action={<Button look="add" onClick={() => onAdd(dish)} aria-label={`Add ${dish.name}, ${rupees(dish.price)}`}><Icon name="plus" className="size-4" />Add</Button>} showRestaurant={false} />)}
    </ul>
  );

  return (
    <div className="grid min-w-0 content-start gap-8">
      <section aria-labelledby="menu-title">
        <h2 id="menu-title" className="text-xl wrap-any">Menu for {me.name}</h2>
        <p className="mt-1 text-soft">{needsInWords(me)}</p>
        <p className="text-[0.9375rem] text-soft">Photos are for illustration</p>
        {suitable.length ? rows(suitable) : <p className="mt-2">No dish here fits what you told us. Ask the host about another restaurant.</p>}
      </section>
      {unsuitable.length > 0 && (
        <section aria-labelledby="unsuitable-title">
          <h2 id="unsuitable-title" className="text-xl">{plural(unsuitable.length, "dish", "dishes")} you can&apos;t add</h2>
          <p className="mt-1 text-soft">They clash with your diet or allergens.</p>
          {rows(unsuitable)}
        </section>
      )}
    </div>
  );
}
