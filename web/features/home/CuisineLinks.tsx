import Link from "next/link";
import { CuisineArt } from "@/components/cuisine/CuisineArt";
import { searchHref } from "@/lib/search";
import { CUISINES } from "@/lib/types";

export function CuisineLinks() {
  return (
    <nav aria-label="Cuisines" className="mt-4">
      <ul className="grid grid-cols-4 gap-2 @2xl:grid-cols-8">
        {CUISINES.map((cuisine) => (
          <li key={cuisine} className="grid">
            <Link href={searchHref({ cuisine })} className="flex flex-col items-center gap-1 rounded-sm border border-rule bg-ticket px-1 py-2 text-center text-[0.9375rem] leading-tight hover:border-edge">
              <CuisineArt cuisine={cuisine} className="size-12 @4xl:size-16" />
              <span className="my-auto">{cuisine}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
