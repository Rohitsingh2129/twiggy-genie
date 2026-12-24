"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api, messageOf } from "@/lib/api";
import { isOn } from "@/lib/features";
import { useNotices } from "@/state/notices";
import { Icon } from "./ui/Icon";

const LINKS = [
  { href: "/chat", label: "Chat" },
  { href: "/restaurants", label: "Restaurants" },
  { href: "/orders", label: "Orders" },
  { href: "/profile", label: "Profile" },
  ...(isOn("attackReport") ? [{ href: "/safety-tests", label: "Safety tests" }] : []),
];
const LINK = "flex min-h-11 items-center px-3 decoration-turmeric decoration-4 underline-offset-8 hover:underline aria-[current=page]:font-bold aria-[current=page]:underline";

export function AppHeader({ badge }: { badge: ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { notify } = useNotices();

  const logOut = async () => {
    try {
      await api.logOut();
      router.push("/login");
    } catch (error) { notify(messageOf(error)); }
  };

  return (
    <header className="relative z-30 flex shrink-0 flex-wrap items-center gap-x-2 border-b border-rule bg-steel px-4 lg:px-6">
      <Link href="/chat" className="type-wide mr-auto flex min-h-14 items-center text-2xl font-extrabold lg:mr-6">Twiggy</Link>
      <div className="lg:order-3">{badge}</div>
      <button type="button" aria-expanded={isOpen} aria-controls="main-menu" onClick={() => setOpen(!isOpen)} className="flex min-h-11 min-w-11 items-center justify-center lg:hidden">
        <Icon name={isOpen ? "close" : "menu"} /><span className="sr-only">Menu</span>
      </button>
      <nav id="main-menu" aria-label="Main" className={`${isOpen ? "block" : "hidden"} w-full pb-3 lg:order-2 lg:mr-auto lg:block lg:w-auto lg:pb-0`}>
        <ul className="lg:flex lg:items-center">
          {LINKS.map(({ href, label }) => (
            <li key={href}><Link href={href} onClick={() => setOpen(false)} aria-current={pathname.startsWith(href) ? "page" : undefined} className={LINK}>{label}</Link></li>
          ))}
          <li><button type="button" onClick={logOut} className={LINK}>Log out</button></li>
        </ul>
      </nav>
    </header>
  );
}
