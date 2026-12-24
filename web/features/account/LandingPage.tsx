import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { CITIES } from "@/lib/types";
import { ControlSection } from "./ControlSection";
import { CuisineBand } from "./CuisineBand";
import { ExampleRequest, ExampleTicket } from "./HeroExample";
import { PublicHeader } from "./PublicHeader";

const cityList = new Intl.ListFormat("en-IN").format(CITIES);

/** The public front page. The example in the hero explains the product. */
export function LandingPage({ badge }: { badge: ReactNode }) {
  return (
    <>
      <PublicHeader badge={badge}><ButtonLink href="/login" look="quiet" className="px-0!">Log in</ButtonLink></PublicHeader>
      <main>
        <Hero />
        <ControlSection />
        <CuisineBand />
        <section aria-labelledby="cities" className="mx-auto max-w-7xl px-4 py-16 lg:px-8 lg:py-24">
          <h2 id="cities" className="text-xl">Twiggy delivers in six cities</h2>
          <p className="type-wide mt-3 max-w-[24ch] text-3xl font-extrabold leading-tight text-balance sm:text-5xl lg:max-w-none">{cityList}</p>
          <ButtonLink href="/signup" look="main" className="mt-8 px-6 text-lg">Create an account</ButtonLink>
        </section>
      </main>
    </>
  );
}

function Hero() {
  return (
    <section aria-labelledby="pitch">
      {/* The steel rail that kitchen tickets are clipped to. */}
      <div aria-hidden="true" className="h-4 border-y border-edge bg-steel-deep" />
      <div className="mx-auto grid max-w-7xl gap-x-16 gap-y-6 px-4 pb-14 lg:grid-cols-[1fr_25rem] xl:grid-cols-[1fr_30rem] lg:grid-rows-[auto_auto_1fr] lg:px-8 lg:pb-24">
        <h1 id="pitch" className="type-wide pt-6 text-[2.5rem] font-extrabold leading-[0.98] sm:text-6xl lg:pt-16 xl:text-[5.25rem]">
          Twiggy delivers. Just tell Genie what you feel like.
        </h1>
        <ExampleRequest />
        <div className="max-lg:mt-4 lg:col-start-2 lg:row-span-3 lg:row-start-1"><ExampleTicket /></div>
        <div className="flex flex-wrap items-center gap-3 self-start lg:mt-2">
          <ButtonLink href="/signup" look="main" className="px-6 text-lg">Create an account</ButtonLink>
          <ButtonLink href="/login" className="px-6 text-lg">Log in</ButtonLink>
        </div>
      </div>
    </section>
  );
}
