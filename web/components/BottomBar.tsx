"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useGeniePanel } from "@/state/genie-panel";
import { GenieMark } from "./brand/GenieLogo";
import { Icon, type IconName } from "./ui/Icon";

const ITEM = "flex min-h-14 w-full flex-col items-center justify-center gap-0.5 border-t-3 border-transparent text-[0.9375rem] leading-none aria-[current=page]:border-mango aria-[current=page]:text-link aria-[current=page]:font-bold";

export function BottomBar() {
  const pathname = usePathname();
  const { open } = useGeniePanel();
  const link = (href: string, label: string, icon: IconName) => (
    <li><Link href={href} aria-current={pathname.startsWith(href) ? "page" : undefined} className={ITEM}><Icon name={icon} />{label}</Link></li>
  );
  return (
    <nav aria-label="Main" className="shrink-0 border-t border-rule bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="grid grid-cols-4">
        {link("/home", "Home", "home")}
        {link("/search", "Search", "search")}
        <li><button type="button" aria-current={pathname === "/chat" ? "page" : undefined} onClick={() => open()} className={ITEM}><GenieMark className="size-6" />Genie</button></li>
        {link("/orders", "Orders", "receipt")}
      </ul>
    </nav>
  );
}
