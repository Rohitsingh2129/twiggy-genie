"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ButtonLink } from "@/components/ui/Button";
import { ErrorNote } from "@/components/ui/States";
import { TicketPaper } from "@/components/ui/TicketPaper";
import { useCart } from "@/state/cart";
import { useChat } from "@/state/chat";
import { BudgetMeter } from "./BudgetMeter";
import { RollingRupees } from "./RollingRupees";
import { TicketLines } from "./TicketLines";

export function TicketEditor({ groupControls }: { groupControls: ReactNode }) {
  const { cart, error, reload } = useCart();
  const { preview } = useChat();
  const pathname = usePathname();
  // The page itself has the yellow button: Save profile, or Place order in the chat.
  const isQuiet = pathname === "/profile" || (pathname === "/chat" && preview !== null);
  if (!cart) return null;

  return (
    <TicketPaper className="text-lg leading-6">
      <h2 className="text-2xl wrap-any">{cart.restaurant_name ?? "Your cart"}</h2>
      {error && <div className="mt-4"><ErrorNote message={error} onRetry={() => void reload()} /></div>}
      <ColumnHeads />
      <TicketLines items={cart.items} />
      <p className="mt-4 flex items-center justify-between text-2xl font-bold">Subtotal <RollingRupees amount={cart.subtotal} /></p>
      {cart.budget !== null && <BudgetMeter subtotal={cart.subtotal} budget={cart.budget} />}
      <div className="mt-4 border-t border-rule pt-4 empty:hidden">{groupControls}</div>
      <ButtonLink href="/checkout" look={isQuiet ? "plain" : "main"} className="mt-5 w-full text-lg">Go to checkout</ButtonLink>
    </TicketPaper>
  );
}

function ColumnHeads() {
  return (
    <div aria-hidden="true" className="mt-3 grid grid-cols-[2.25rem_1fr_auto] gap-x-1 border-b-2 border-aubergine pb-1 text-aubergine-soft">
      <span>Qty</span><span>Dish</span><span>Rupees</span>
    </div>
  );
}
