"use client";

import { useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { GeniePanel } from "@/features/chat/GeniePanel";
import { ReplaceTicketDialog } from "@/features/ticket/ReplaceTicketDialog";
import { TicketPanel } from "@/features/ticket/TicketPanel";
import { useIsWide } from "@/lib/use-is-wide";
import { useScrollMemory } from "@/lib/use-scroll-memory";
import { useCart } from "@/state/cart";
import { useGeniePanel } from "@/state/genie-panel";
import { AppHeader } from "./AppHeader";
import { BottomBar } from "./BottomBar";
import { CartBar } from "./CartBar";
import { ProfileProblem } from "./ProfileProblem";
import { SiteFooter } from "./SiteFooter";

/** Header, page, and one column on the right on desktop: Genie if the user
 *  opened it, otherwise the cart if it has dishes. On small screens the bars at
 *  the bottom lead to both, and Genie covers the screen as a sheet. */
export function AppShell({ badge, groupControls, children }: { badge: ReactNode; groupControls: ReactNode; children: ReactNode }) {
  const isWide = useIsWide();
  const pathname = usePathname();
  const isCheckout = pathname === "/checkout";
  const isChat = pathname === "/chat";
  const { isOpen } = useGeniePanel();
  const { cart } = useCart();
  const main = useRef<HTMLElement>(null);
  useScrollMemory(main);
  const isSheetOpen = isOpen && isWide === false;
  const showsTicket = isWide && !isOpen && !isCheckout && Boolean(cart?.items.length);

  return (
    <>
      <div inert={isSheetOpen} className="flex h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-card focus:p-3 focus:text-link">Skip to content</a>
        <AppHeader badge={badge} />
        <ProfileProblem />
        <div className="flex min-h-0 flex-1">
          <main ref={main} id="main" tabIndex={-1} className="@container relative min-w-0 flex-1 overflow-y-auto outline-none">
            {isChat ? children : (
              <>
                <div className="min-h-full">{children}</div>
                <SiteFooter />
              </>
            )}
          </main>
          {isOpen && isWide && <GeniePanel look="panel" />}
          {showsTicket && <TicketPanel groupControls={groupControls} />}
        </div>
        {!isCheckout && !isChat && <CartBar className="lg:hidden" />}
        <BottomBar />
      </div>
      {isSheetOpen && <GeniePanel look="sheet" />}
      <ReplaceTicketDialog />
    </>
  );
}
