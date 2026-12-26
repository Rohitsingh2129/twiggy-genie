"use client";

import { useEffect, useId, useRef, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CartBar } from "@/components/CartBar";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useGeniePanel } from "@/state/genie-panel";
import { ChatPanel } from "./ChatPanel";
import { useReturnFocus } from "./use-return-focus";

const LOOKS = {
  panel: "flex w-[26rem] shrink-0 flex-col border-l border-rule bg-steel",
  sheet: "fixed inset-x-0 top-0 z-40 flex h-dvh flex-col bg-steel",
};

export function GeniePanel({ look }: { look: "panel" | "sheet" }) {
  const { close, leave } = useGeniePanel();
  const pathname = usePathname();
  const isCheckout = pathname === "/checkout";
  const hasMainAction = isCheckout || pathname === "/profile" || pathname.startsWith("/orders");
  const isSheet = look === "sheet";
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
    <div ref={panel} role={isSheet ? "dialog" : "complementary"} aria-modal={isSheet || undefined} aria-labelledby={titleId} onClick={onClick} className={LOOKS[look]}>
      <div className="flex min-h-14 shrink-0 items-center gap-1 border-b border-rule bg-ticket pr-2 pl-4">
        <Title id={titleId} className="mr-auto text-xl">Genie</Title>
        <Link href="/chat" className="inline-flex min-h-11 items-center px-2 underline decoration-edge underline-offset-4 hover:decoration-aubergine">Open full page</Link>
        <Button look="quiet" onClick={close} className="px-2"><Icon name="close" />Close</Button>
      </div>
      <div className="min-h-0 flex-1">
        <ChatPanel look="panel" hasMainAction={hasMainAction}>{!isCheckout && <CartBar />}</ChatPanel>
      </div>
    </div>
  );
}
