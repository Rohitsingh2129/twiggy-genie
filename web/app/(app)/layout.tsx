import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { DemoBadge } from "@/components/DemoBadge";
import { GroupControls } from "@/features/orders/GroupControls";
import { OrderWatcher } from "@/features/orders/OrderWatcher";
import { isOn } from "@/lib/features";
import { closedInDemo } from "@/lib/server/demo-info";
import { readToken } from "@/lib/server/session";
import { CartProvider } from "@/state/cart";
import { ChatProvider } from "@/state/chat";
import { CheckoutProvider } from "@/state/checkout";
import { GeniePanelProvider } from "@/state/genie-panel";
import { ProfileProvider } from "@/state/profile";

/** The signed-in app. The providers live here so that the cart, the checkout
 *  and the conversation with Genie survive moving between pages. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  if (!(await readToken())) redirect("/login");
  const closed = await closedInDemo();

  return (
    <ProfileProvider><CartProvider><ChatProvider><CheckoutProvider><GeniePanelProvider>
      <AppShell badge={closed && <DemoBadge closed={closed} />} groupControls={isOn("groupOrders") ? <GroupControls /> : null}>{children}</AppShell>
      {isOn("liveTracking") && <OrderWatcher />}
    </GeniePanelProvider></CheckoutProvider></ChatProvider></CartProvider></ProfileProvider>
  );
}
