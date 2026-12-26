"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { isOn } from "@/lib/features";
import { useProfile } from "@/state/profile";
import { langOf } from "./text-language";

const EXAMPLES = [
  "Something nice for dinner",
  "Something spicy under 300",
  "Veg dinner under 350 without dairy",
  "Surprise me under 250",
  ...(isOn("hinglish") ? ["250 ke andar kuch veg", "₹300 से कम में कुछ तीखा"] : []),
];

export function EmptyChat({ isPanel, starters, onSend }: { isPanel: boolean; starters: ReactNode; onSend: (text: string) => void }) {
  const { profile } = useProfile();
  const firstName = profile?.name.trim().split(/\s+/)[0];

  const Title = isPanel ? "h2" : "h1";
  const Subtitle = isPanel ? "h3" : "h2";

  return (
    <div className="grid gap-8 @max-lg:gap-6">
      <div>
        <Title className="text-2xl wrap-any @lg:text-3xl @2xl:text-4xl">{firstName ? `What are you hungry for, ${firstName}?` : "What are you hungry for?"}</Title>
        <p className="mt-3 max-w-[56ch]">Tell Genie in your own words. It finds dishes that suit your diet, allergies and budget, adds them to your cart, and orders only after you say yes. You can also browse by yourself. It&apos;s the same cart.</p>
        {profile && !profile.address && (
          <p className="mt-3">
            You&apos;ll need a delivery address before you can order.{" "}
            <Link href="/profile" className="inline-block py-2 font-semibold underline underline-offset-4">Add your address</Link>
          </p>
        )}
      </div>
      <section aria-labelledby="examples">
        <Subtitle id="examples" className="text-xl">Try one of these</Subtitle>
        <ul className="mt-2 grid gap-x-8 @2xl:grid-cols-2">
          {EXAMPLES.map((example) => (
            <li key={example} className="border-b border-rule">
              <button type="button" lang={langOf(example)} onClick={() => onSend(example)} className="group flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left hover:underline">
                {example}
                <Icon name="send" className="size-4 text-aubergine-soft group-hover:text-aubergine" />
              </button>
            </li>
          ))}
        </ul>
      </section>
      {starters}
    </div>
  );
}
