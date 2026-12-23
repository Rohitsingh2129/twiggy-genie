import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { rupees } from "@/lib/format";
import type { Restaurant } from "@/lib/types";
import { CuisineArt } from "./CuisineArt";
import { hoursOf } from "./hours";

/** Open restaurants first, with full details. Closed ones follow, smaller. */
export function RestaurantList({ restaurants }: { restaurants: Restaurant[] }) {
  const open = restaurants.filter((it) => it.is_open);
  const closed = restaurants.filter((it) => !it.is_open);
  return (
    <>
      {open.length > 0 && (
        <section aria-labelledby="open-now">
          <h2 id="open-now" className="sr-only">Open now</h2>
          <ul>{open.map((it) => <OpenRow key={it.id} restaurant={it} />)}</ul>
        </section>
      )}
      {closed.length > 0 && (
        <section aria-labelledby="closed-now" className="mt-8">
          <h2 id="closed-now" className="border-b-2 border-aubergine pb-2 text-xl">Closed now</h2>
          <ul>{closed.map((it) => <ClosedRow key={it.id} restaurant={it} />)}</ul>
        </section>
      )}
    </>
  );
}

function OpenRow({ restaurant }: { restaurant: Restaurant }) {
  return (
    <li className="relative grid grid-cols-[4.5rem_1fr] items-center gap-x-4 border-b border-rule py-4 hover:bg-ticket/60 @2xl:grid-cols-[6rem_1fr_auto] @2xl:gap-x-6">
      <CuisineArt cuisine={restaurant.cuisine} className="w-full self-start" />
      <div className="min-w-0">
        <NameLink restaurant={restaurant} className="text-xl @2xl:text-2xl" />
        <p className="mt-0.5">{restaurant.cuisine}, open {hoursOf(restaurant)}</p>
        <p className="text-aubergine-soft tabular">{restaurant.veg_dish_count} of {restaurant.dish_count} dishes veg</p>
      </div>
      <dl className="type-ticket mt-2 flex flex-wrap items-baseline gap-x-5 text-lg @max-2xl:col-start-2 @2xl:mt-0 @2xl:grid @2xl:grid-cols-[4rem_4.5rem_6.5rem] @2xl:text-xl">
        <Fact label="Rating"><Icon name="star" className="size-4" />{restaurant.rating.toFixed(1)}</Fact>
        <Fact label="Arrives in">{restaurant.eta_minutes} min</Fact>
        <Fact label="Cheapest dish"><span className="font-normal">from</span> {rupees(restaurant.price_from)}</Fact>
      </dl>
    </li>
  );
}

function ClosedRow({ restaurant }: { restaurant: Restaurant }) {
  return (
    <li className="relative flex items-center gap-4 border-b border-rule py-3 hover:bg-ticket/60">
      <CuisineArt cuisine={restaurant.cuisine} className="size-12" />
      <div className="min-w-0">
        <NameLink restaurant={restaurant} className="text-lg" />
        <p>{restaurant.cuisine}. <strong>Closed now.</strong> Usual hours are {hoursOf(restaurant)}.</p>
      </div>
    </li>
  );
}

/** The link is stretched over the whole row by its ::after. */
function NameLink({ restaurant, className }: { restaurant: Restaurant; className: string }) {
  return (
    <h3 className={`wrap-any ${className}`}>
      <Link href={`/restaurants/${encodeURIComponent(restaurant.id)}`} className="after:absolute after:inset-0">{restaurant.name}</Link>
    </h3>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><dt className="sr-only">{label}</dt><dd className="flex items-center gap-1 font-bold @2xl:justify-end">{children}</dd></div>;
}
