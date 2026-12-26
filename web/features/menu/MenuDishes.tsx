import { AddControl } from "@/components/AddControl";
import { DishRow } from "@/components/DishRow";
import { plural } from "@/lib/format";
import type { DishGroup } from "./menu-groups";

export function MenuDishes({ groups }: { groups: DishGroup[] }) {
  return (
    <div className="grid gap-6 @max-3xl:[&_button]:scroll-mt-20">
      {groups.map(({ id, name, dishes }) => (
        <section key={id} id={id} aria-labelledby={`${id}-name`} className="min-w-0 scroll-mt-4 @max-3xl:scroll-mt-20">
          <div className="mb-2 flex items-baseline justify-between gap-4">
            <h2 id={`${id}-name`} tabIndex={-1} className="min-w-0 text-xl wrap-any">{name}</h2>
            {dishes.length > 1 && <p className="whitespace-nowrap text-aubergine-soft">{plural(dishes.length, "choice")}</p>}
          </div>
          <ul className="rounded-sm border border-rule bg-ticket px-4">
            {dishes.map((dish) => <DishRow key={dish.id} dish={dish} action={<AddControl dish={dish} />} showRestaurant={false} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}
