import type { ReactNode } from "react";
import Link from "next/link";
import { FoodPhoto } from "@/components/food/FoodPhoto";
import { getCuisinePicture } from "@/lib/food";
import { searchHref } from "@/lib/search";
import { CUISINES, type Restaurant } from "@/lib/types";
import { HomeSection } from "./HomeSection";

const LIST = "relative -mx-4 flex scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 @2xl:mx-0 @2xl:justify-between @2xl:overflow-visible @2xl:px-0";
const ITEM = "w-22 shrink-0 @2xl:w-auto @2xl:min-w-0 @2xl:shrink @2xl:basis-32";
const ROUND = "flex size-20 justify-center overflow-hidden rounded-full @4xl:size-28";

/** Only cuisines with a restaurant in the user's city. All of them if the list didn't load. */
export function CuisineLinks({ restaurants, hasFailed }: { restaurants: Restaurant[] | undefined; hasFailed: boolean }) {
  if (!restaurants && !hasFailed) {
    return (
      <Section>
        <div role="status" className={LIST}>
          <span className="sr-only">Loading cuisines</span>
          {CUISINES.map((cuisine) => (
            <span key={cuisine} aria-hidden="true" className={`grid justify-items-center gap-3 py-1 ${ITEM}`}>
              <span className={`${ROUND} bg-well`} /><span className="h-5 w-16 rounded-sm bg-well" />
            </span>
          ))}
        </div>
      </Section>
    );
  }
  const cuisines = restaurants ? CUISINES.filter((cuisine) => restaurants.some((it) => it.cuisine === cuisine)) : CUISINES;
  if (cuisines.length === 0) return null;
  return (
    <Section>
      <ul className={LIST}>
        {cuisines.map((cuisine) => (
          <li key={cuisine} className={ITEM}>
            <Link href={searchHref({ cuisine })} className="group grid justify-items-center gap-2 py-1 text-center text-[0.9375rem] leading-tight font-semibold">
              <span className={`${ROUND} transition-shadow duration-150 group-hover:shadow-lift`}>
                <FoodPhoto picture={{ ...getCuisinePicture(cuisine), alt: "" }} sizes="10rem" isFirst className="h-full shrink-0" />
              </span>
              <span className="decoration-link underline-offset-4 group-hover:underline">{cuisine}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const Section = ({ children }: { children: ReactNode }) => <HomeSection id="cuisines" title="Cuisines">{children}</HomeSection>;
