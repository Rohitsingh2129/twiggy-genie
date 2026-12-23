import { CuisineArt } from "@/features/browse/CuisineArt";
import { CUISINES } from "@/lib/types";

/** The eight kinds of cooking on Twiggy. */
export function CuisineBand() {
  return (
    <section aria-labelledby="cuisines" className="bg-ticket">
      <div className="mx-auto max-w-7xl px-4 py-14 lg:px-8 lg:py-20">
        <h2 id="cuisines" className="type-wide text-3xl font-extrabold sm:text-4xl">Eight kinds of hungry</h2>
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 xs:grid-cols-4 lg:grid-cols-8 lg:gap-x-6">
          {CUISINES.map((cuisine) => (
            <li key={cuisine} className="grid justify-items-center gap-3 text-center font-semibold leading-tight">
              <CuisineArt cuisine={cuisine} className="w-full max-w-32" />
              {cuisine}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
