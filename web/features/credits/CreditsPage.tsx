import type { ReactNode } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { ButtonLink } from "@/components/ui/Button";
import { PublicHeader } from "@/features/account/PublicHeader";
import credits from "@/public/food/credits.json";
import { CreditRow, type PhotoCredit } from "./CreditRow";

const CREDITS: PhotoCredit[] = credits;

export function CreditsPage({ badge, isSignedIn }: { badge: ReactNode; isSignedIn: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader badge={badge}>
        <ButtonLink href={isSignedIn ? "/home" : "/login"} look="quiet" className="px-0!">{isSignedIn ? "Home" : "Log in"}</ButtonLink>
      </PublicHeader>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 lg:px-8 lg:py-14">
        <h1 className="type-wide text-4xl font-extrabold">Photo credits</h1>
        <p className="mt-3 max-w-prose text-lg">The photos on Twiggy are for illustration, so your food may look different. Thank you to the people who share them.</p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {CREDITS.map((credit) => <CreditRow key={credit.file} credit={credit} />)}
        </ul>
      </main>
      <div className="w-full"><SiteFooter /></div>
    </div>
  );
}
