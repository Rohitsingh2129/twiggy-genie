"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cartInWords } from "@/lib/format";
import { isOn } from "@/lib/features";
import { useCart } from "@/state/cart";
import { useGeniePanel } from "@/state/genie-panel";
import { useProfile } from "@/state/profile";
import { HeaderSearch } from "./HeaderSearch";
import { GenieMark } from "./brand/GenieLogo";
import { TwiggyLogo } from "./brand/TwiggyLogo";
import { ThemeButton } from "./ThemeButton";
import { Icon } from "./ui/Icon";

const ITEM = "flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-sm px-1.5 lg:px-2.5 decoration-mango decoration-4 underline-offset-8 hover:underline aria-[current=page]:font-bold aria-[current=page]:underline";
const WIDE_ONLY = "hidden lg:flex";

export function AppHeader({ badge }: { badge: ReactNode }) {
  const pathname = usePathname();
  const { profile } = useProfile();
  const { cart } = useCart();
  const genie = useGeniePanel();
  const isChatPage = pathname === "/chat";
  const current = (href: string) => (pathname.startsWith(href) ? "page" as const : undefined);
  const showsSearch = pathname === "/home" || pathname === "/search";

  return (
    <header className="on-brand-bar relative z-30 flex shrink-0 flex-wrap items-center gap-x-1 px-4 lg:min-h-16 lg:flex-nowrap lg:px-6">
      <Link href="/home" className="mr-2 flex min-h-14 items-center"><TwiggyLogo /></Link>
      {profile && (
        <Link href="/profile" aria-label={`Delivering in ${profile.city}. Change city`} className={`${ITEM} mr-auto min-w-0 text-on-brand-soft lg:mr-3`}><span className="truncate">{profile.city}</span></Link>
      )}
      <HeaderSearch className={`order-last w-full mb-3 lg:order-none lg:block lg:max-w-xl lg:flex-1 lg:mb-0 ${showsSearch ? "" : "hidden"} ${profile ? "" : "lg:ml-auto"}`} />
      <div className="flex items-center gap-x-1 lg:ml-auto max-lg:ml-auto">
        {badge}
        <ThemeButton className="hidden lg:flex" />
        <button type="button" aria-expanded={isChatPage ? undefined : genie.isOpen} onClick={() => (genie.isOpen ? genie.close() : genie.open())}
          className="mx-1.5 hidden min-h-11 items-center gap-2 whitespace-nowrap rounded-sm border border-on-brand/30 bg-bubble pr-4 pl-2 font-semibold text-on-brand hover:border-on-brand lg:flex">
          <GenieMark className="size-7" />Ask Genie
        </button>
        {isOn("attackReport") && <Link href="/safety-tests" aria-current={current("/safety-tests")} className={`${ITEM} ${WIDE_ONLY}`}>Safety tests</Link>}
        <Link href="/orders" aria-current={current("/orders")} className={`${ITEM} ${WIDE_ONLY}`}>Orders</Link>
        <Link href="/profile" aria-current={current("/profile")} className={ITEM}>Profile</Link>
        <Link href="/checkout" aria-current={current("/checkout")} className={`${ITEM} ${WIDE_ONLY} tabular`}>
          <Icon name="bag" />{cart?.items.length ? <><span className="sr-only">Cart, </span>{cartInWords(cart)}</> : "Cart"}
        </Link>
      </div>
    </header>
  );
}
