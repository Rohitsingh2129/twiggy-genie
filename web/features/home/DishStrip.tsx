import { AddControl } from "@/components/AddControl";
import { DishRow } from "@/components/DishRow";
import type { Dish } from "@/lib/types";
import { HomeSection } from "./HomeSection";

const FEWEST = 2;
const SCROLLING = "relative @max-4xl:-mx-4 @max-4xl:flex @max-4xl:snap-x @max-4xl:scroll-px-4 @max-4xl:gap-4 @max-4xl:overflow-x-auto @max-4xl:px-4 @max-4xl:pb-4 @max-4xl:[&>li]:w-64 @max-4xl:[&>li]:shrink-0 @max-4xl:[&>li]:snap-start lg:@max-4xl:-mx-8 lg:@max-4xl:scroll-px-8 lg:@max-4xl:px-8";

/** One line of small cards. Where they don't fit side by side they scroll, and
 *  the last one is cut off to show that there is more. */
export function DishStrip({ id, title, dishes }: { id: string; title: string; dishes: Dish[] }) {
  if (dishes.length < FEWEST) return null;
  return (
    <HomeSection id={id} title={title}>
      <ul className={`${SCROLLING} @4xl:grid @4xl:grid-cols-4 @4xl:gap-4`}>
        {dishes.map((dish) => <DishRow key={dish.id} dish={dish} look="card" action={<AddControl dish={dish} />} />)}
      </ul>
    </HomeSection>
  );
}
