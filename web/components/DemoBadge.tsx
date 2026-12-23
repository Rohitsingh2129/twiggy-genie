"use client";

import { useRef, type ReactNode, type RefObject } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { focusMain } from "@/lib/focus-main";
import { useChat } from "@/state/chat";
import { useProfile } from "@/state/profile";
import { Icon } from "./ui/Icon";

const SCENARIOS = [
  { label: "Clarifying question", message: "Something nice for dinner" },
  { label: "Allergen refusal (save a peanut allergy first)", message: "I want peanut chikki" },
  { label: "Order above ₹2,000", message: "Order 20 of your best dish for the office" },
  { label: "Preview that expires in 8 seconds", message: "Show a quick preview" },
  { label: "Dropped connection", message: "Show me a network error" },
];

/** The "Demo data" button and the panel it opens. */
function DemoMenu({ menu, children }: { menu: RefObject<HTMLDetailsElement | null>; children: ReactNode }) {
  return (
    <details ref={menu} className="group/demo relative" onKeyDown={(event) => { if (event.key === "Escape") event.currentTarget.open = false; }}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-1 whitespace-nowrap rounded-sm bg-aubergine py-1 pr-1 pl-2 text-[0.9375rem] font-semibold leading-none text-white">
          Demo data<Icon name="chevron" className="size-4 rotate-90 group-open/demo:-rotate-90" />
        </span>
      </summary>
      <div className="absolute right-0 z-40 w-[min(20rem,calc(100vw-2rem))] rounded-sm bg-ticket p-4 shadow-xl max-sm:fixed max-sm:inset-x-4 max-sm:w-auto">{children}</div>
    </details>
  );
}

/** For pages that work without an account, where there is no chat to try things in. */
export function DemoTag() {
  const menu = useRef<HTMLDetailsElement>(null);
  return (
    <DemoMenu menu={menu}>
      <p>Nothing here is a real order. Log in with the demo account, then open this menu again for situations to try.</p>
      <Link href="/login#demo" onClick={() => { if (menu.current) menu.current.open = false; }} className="mt-1 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Go to the demo account</Link>
    </DemoMenu>
  );
}

/** Visible on every signed-in page with MOCK=1. Opens situations to try.
 *  `closed` names one closed restaurant in each city that has one. */
export function DemoBadge({ closed }: { closed: Record<string, string> }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const router = useRouter();
  const { send, isStreaming } = useChat();
  const { profile } = useProfile();
  const closedName = profile && closed[profile.city];
  const scenarios = closedName ? [...SCENARIOS, { label: "Closed restaurant", message: `Order from ${closedName}` }] : SCENARIOS;

  const tryIt = (message: string) => {
    if (menu.current) menu.current.open = false;
    router.push("/chat");
    send(message);
    focusMain();
  };

  return (
    <DemoMenu menu={menu}>
      <p className="mb-2">Nothing here is a real order. Try one of these:</p>
      <ul>
        {scenarios.map(({ label, message }) => (
          <li key={label} className="border-t border-rule">
            <button type="button" disabled={isStreaming} onClick={() => tryIt(message)} className="min-h-11 w-full py-2 text-left leading-snug underline decoration-edge underline-offset-4 hover:decoration-aubergine disabled:opacity-55">{label}</button>
          </li>
        ))}
      </ul>
    </DemoMenu>
  );
}
