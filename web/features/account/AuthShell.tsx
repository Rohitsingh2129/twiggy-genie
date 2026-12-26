import type { ReactNode } from "react";
import { FoodPhoto } from "@/components/food/FoodPhoto";
import { getCuisinePicture } from "@/lib/food";
import type { Cuisine } from "@/lib/types";
import { PublicHeader } from "./PublicHeader";

const SHOWN: Cuisine[] = ["South Indian", "Biryani", "Street Food", "Desserts"];

interface AuthShellProps { badge: ReactNode; title: string; intro: string; children: ReactNode }

export function AuthShell({ badge, title, intro, children }: AuthShellProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader badge={badge} />
      <div className="grid flex-1 lg:grid-cols-2">
        <main className="w-full max-w-lg px-4 py-10 sm:px-8 lg:self-center lg:justify-self-end lg:py-16 lg:pr-16">
          <h1 className="type-wide text-4xl font-extrabold">{title}</h1>
          <p className="mt-3 mb-8 text-lg text-soft">{intro}</p>
          {children}
        </main>
        <div aria-hidden="true" className="hidden border-l border-rule bg-card p-12 lg:grid">
          <div className="m-auto grid w-full max-w-xl grid-cols-2 gap-6">
            {SHOWN.map((cuisine) => <FoodPhoto key={cuisine} picture={getCuisinePicture(cuisine)} sizes="17rem" className="w-full rounded-card" />)}
          </div>
        </div>
      </div>
    </div>
  );
}
