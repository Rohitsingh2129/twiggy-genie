import type { ReactNode } from "react";
import { GenieMark } from "@/components/brand/GenieLogo";
import { FoodPhoto } from "@/components/food/FoodPhoto";
import { SiteFooter } from "@/components/SiteFooter";
import { ButtonLink } from "@/components/ui/Button";
import { getDishPicture } from "@/lib/food";
import { CITIES } from "@/lib/types";
import { ControlSection } from "./ControlSection";
import { CuisineBand } from "./CuisineBand";
import { ExampleRequest, ExampleTicket } from "./HeroExample";
import { withNext } from "./next-page";
import { PublicHeader } from "./PublicHeader";

const cityList = new Intl.ListFormat("en-IN").format(CITIES);

export function LandingPage({ badge, isSignedIn }: { badge: ReactNode; isSignedIn: boolean }) {
  return (
    <>
      <PublicHeader badge={badge}>{isSignedIn
        ? <ButtonLink href="/profile" look="quiet" className="px-0!">Profile</ButtonLink>
        : <ButtonLink href="/login" look="quiet" className="px-0!">Log in</ButtonLink>}</PublicHeader>
      <main>
        <Hero isSignedIn={isSignedIn} />
        <ControlSection />
        <CuisineBand />
        <section aria-labelledby="cities" className="mx-auto max-w-7xl px-4 pt-14 pb-6 lg:px-8 lg:pt-20 lg:pb-10">
          <h2 id="cities" className="text-xl">Twiggy delivers in six cities</h2>
          <p className="type-wide mt-3 max-w-[24ch] text-3xl font-extrabold leading-tight text-balance sm:text-4xl lg:max-w-none">{cityList}</p>
          {!isSignedIn && <ButtonLink href="/signup" className="mt-8 px-6 text-lg">Create an account</ButtonLink>}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

function Hero({ isSignedIn }: { isSignedIn: boolean }) {
  return (
    <section aria-labelledby="pitch" className="mx-auto grid max-w-7xl gap-x-16 gap-y-10 px-4 py-10 lg:grid-cols-2 lg:px-8 lg:py-16">
      <div className="grid content-center gap-8">
        <h1 id="pitch" className="type-wide text-[2.5rem] font-extrabold leading-none sm:text-6xl xl:text-7xl">
          Twiggy delivers. Pick it yourself, or just ask Genie.
        </h1>
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <ButtonLink href={isSignedIn ? "/home" : withNext("/login", "/home")} look="main" className="px-6 text-lg">Browse food</ButtonLink>
            <ButtonLink href={isSignedIn ? "/chat" : withNext("/login", "/chat")} className="px-6 text-lg"><GenieMark className="-ml-2 size-7" />Ask Genie</ButtonLink>
          </div>
          {!isSignedIn && <p className="mt-3 text-soft">You log in or create an account first.</p>}
        </div>
        <ExampleRequest />
      </div>
      <div>
        <FoodPhoto picture={getDishPicture({ name: "Masala Dosa" })} sizes="(min-width: 80rem) 36rem, (min-width: 64rem) 46vw, 92vw" isFirst className="w-full rounded-card" />
        <div className="relative mx-auto -mt-12 w-[min(22rem,100%-2rem)] sm:-mt-32 lg:mr-8"><ExampleTicket /></div>
      </div>
    </section>
  );
}
