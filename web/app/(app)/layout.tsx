import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { ProfileProblem } from "@/components/ProfileProblem";
import { DemoBadge } from "@/components/DemoBadge";
import { GroupControls } from "@/features/orders/GroupControls";
import { OrderWatcher } from "@/features/orders/OrderWatcher";
import { ReplaceTicketDialog } from "@/features/ticket/ReplaceTicketDialog";
import { TicketBar } from "@/features/ticket/TicketBar";
import { TicketPanel } from "@/features/ticket/TicketPanel";
import { isOn } from "@/lib/features";
import { closedInDemo } from "@/lib/server/demo-info";
import { readToken } from "@/lib/server/session";
import { CartProvider } from "@/state/cart";
import { ChatProvider } from "@/state/chat";
import { ProfileProvider } from "@/state/profile";
import { TicketSheetProvider } from "@/state/ticket-sheet";

/** The signed-in app: header on top, page on the left, ticket on the right.
 *  The providers live here so the chat survives moving between pages. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  if (!(await readToken())) redirect("/login");
  const closed = await closedInDemo();
  const groupControls = isOn("groupOrders") ? <GroupControls /> : null;

  return (
    <ProfileProvider><CartProvider><ChatProvider><TicketSheetProvider>
      <div className="flex h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-ticket focus:p-3">Skip to content</a>
        <AppHeader badge={closed && <DemoBadge closed={closed} />} />
        <ProfileProblem />
        <div className="flex min-h-0 flex-1">
          <main id="main" tabIndex={-1} className="relative min-w-0 flex-1 overflow-y-auto outline-none">{children}</main>
          <TicketPanel groupControls={groupControls} />
        </div>
        <TicketBar groupControls={groupControls} />
        <ReplaceTicketDialog />
        {isOn("liveTracking") && <OrderWatcher />}
      </div>
    </TicketSheetProvider></ChatProvider></CartProvider></ProfileProvider>
  );
}
