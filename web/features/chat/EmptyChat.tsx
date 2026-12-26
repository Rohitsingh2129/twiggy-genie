"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { GenieMark } from "@/components/brand/GenieLogo";
import { Icon } from "@/components/ui/Icon";
import { isOn } from "@/lib/features";
import { useProfile } from "@/state/profile";
import { langOf } from "./text-language";

const EXAMPLES = [
  "Something nice",
  "Something spicy under 300",
  "Veg dinner under 350 without dairy",
  "Surprise me under 250",
  ...(isOn("hinglish") ? ["250 ke andar kuch veg", "₹300 से कम में कुछ तीखा"] : []),
];

export function EmptyChat({ starters, onSend }: { starters: ReactNode; onSend: (text: string) => void }) {
  const { profile } = useProfile();
  const firstName = profile?.name.trim().split(/\s+/)[0];

  return (
    <div className="grid gap-8 @max-lg:gap-6">
      <div>
        <GenieMark className="mb-4 hidden size-14 @2xl:block" />
        <h2 className="text-2xl wrap-any @lg:text-3xl @2xl:text-4xl">{firstName ? `What are you hungry for, ${firstName}?` : "What are you hungry for?"}</h2>
        <p className="mt-3 max-w-[56ch]">Tell Genie in your own words. It finds dishes that suit your diet, allergies and budget. You choose, and it orders only after you say yes. You can also browse by yourself. It&apos;s the same cart.</p>
        {profile && !profile.address && (
          <p className="mt-3">
            You&apos;ll need a delivery address before you can order.{" "}
            <Link href="/profile" className="inline-block py-2 font-semibold text-link underline underline-offset-4">Add your address</Link>
          </p>
        )}
      </div>
      <section aria-labelledby="examples">
        <h3 id="examples" className="text-xl">Try one of these</h3>
        <ul className="mt-3 grid gap-2 @2xl:grid-cols-2 @2xl:gap-3">
          {EXAMPLES.map((example) => (
            <li key={example}>
              <button type="button" lang={langOf(example)} onClick={() => onSend(example)} className="group flex min-h-12 w-full items-center justify-between gap-3 rounded-card border border-rule bg-card px-4 py-2 text-left leading-snug transition-shadow duration-150 hover:border-link hover:shadow-lift">
                {example}
                <Icon name="send" className="size-4 text-link" />
              </button>
            </li>
          ))}
        </ul>
      </section>
      {starters}
    </div>
  );
}
