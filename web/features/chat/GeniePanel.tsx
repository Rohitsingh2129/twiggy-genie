"use client";

import { useEffect, useId, useRef, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { GenieLogo } from "@/components/brand/GenieLogo";
import { Icon } from "@/components/ui/Icon";
import { useGeniePanel } from "@/state/genie-panel";
import { ChatPanel } from "./ChatPanel";
import { BAR_ITEM, GenieBar } from "./GenieBar";
import { useOrderToTrack } from "./use-order-to-track";
import { useReturnFocus } from "./use-return-focus";

const LOOKS = {
  panel: "flex w-[26rem] shrink-0 flex-col border-l border-rule",
  sheet: "fixed inset-x-0 top-0 z-40 flex h-dvh flex-col",
};

export function GeniePanel({ look }: { look: "panel" | "sheet" }) {
  const { close, leave } = useGeniePanel();
  const pathname = usePathname();
  const isCheckout = pathname === "/checkout";
  const isSheet = look === "sheet";
  const orderToTrack = useOrderToTrack();
  // Checkout has nothing left to do once Genie has placed the order.
  const hasMainAction = !isSheet && ((isCheckout && !orderToTrack) || pathname === "/profile" || pathname.startsWith("/orders"));
  const Title = isSheet ? "h1" : "h2"; // The sheet hides the page and its h1.
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const goToPage = useReturnFocus();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
      if (document.querySelector("dialog[open]")) return;
      if (isSheet || panel.current?.contains(document.activeElement)) close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [close, isSheet]);

  /** The sheet would hide the page a link leads to. Next.js prevents the default
   *  only when it changes the page itself, so a new tab closes nothing. */
  const onClick = (event: MouseEvent) => {
    const link = event.target instanceof Element && event.target.closest("a");
    if (!link || !event.defaultPrevented) return;
    if (!isSheet && link.pathname !== "/chat") return;
    goToPage();
    leave();
  };

  return (
    <div ref={panel} data-look="genie" role={isSheet ? "dialog" : "complementary"} aria-modal={isSheet || undefined} aria-labelledby={titleId} onClick={onClick} className={LOOKS[look]}>
      <GenieBar>
        <Title id={titleId} className="mr-auto"><GenieLogo /></Title>
        <Link href="/chat" className={BAR_ITEM}>Open full page</Link>
        <button type="button" onClick={close} className={BAR_ITEM}><Icon name="close" /><span className="max-[22rem]:sr-only">Close</span></button>
      </GenieBar>
      <div className="min-h-0 flex-1">
        <ChatPanel look="panel" hasMainAction={hasMainAction} showsCart={!isCheckout} />
      </div>
    </div>
  );
}
