import { FoodPhoto } from "@/components/food/FoodPhoto";
import { getCuisinePicture } from "@/lib/food";
import { CUISINES } from "@/lib/types";

export function CuisineBand() {
  return (
    <section aria-labelledby="cuisines" className="border-y border-rule bg-card">
      <div className="mx-auto max-w-7xl px-4 py-14 lg:px-8 lg:py-20">
        <h2 id="cuisines" className="type-wide text-3xl font-extrabold sm:text-4xl">Eight kinds of hungry</h2>
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 lg:gap-x-6 lg:gap-y-8">
          {CUISINES.map((cuisine) => (
            <li key={cuisine} className="grid gap-2.5 text-lg leading-tight font-semibold">
              <FoodPhoto picture={{ ...getCuisinePicture(cuisine), alt: "" }} sizes="(min-width: 40rem) 18rem, 45vw" className="w-full rounded-card" />
              {cuisine}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
