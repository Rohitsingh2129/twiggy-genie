import type { ReactNode } from "react";
import { CuisineArt } from "@/features/browse/CuisineArt";
import { CUISINES } from "@/lib/types";
import { PublicHeader } from "./PublicHeader";

interface AuthShellProps { badge: ReactNode; title: string; intro: string; children: ReactNode }

/** The page around the sign up and log in forms. */
export function AuthShell({ badge, title, intro, children }: AuthShellProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader badge={badge} />
      <div className="grid flex-1 border-t border-rule lg:grid-cols-2">
        <main className="w-full max-w-lg px-4 py-10 sm:px-8 lg:justify-self-end lg:py-16 lg:pr-16">
          <h1 className="type-wide text-4xl font-extrabold">{title}</h1>
          <p className="mt-3 mb-8 text-lg">{intro}</p>
          {children}
        </main>
        <div aria-hidden="true" className="hidden content-center justify-items-center gap-10 bg-ticket p-12 lg:grid lg:grid-cols-2">
          {CUISINES.map((cuisine) => <CuisineArt key={cuisine} cuisine={cuisine} className="size-32" />)}
        </div>
      </div>
    </div>
  );
}
