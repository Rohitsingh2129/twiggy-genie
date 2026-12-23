"use client";

import { useId, type ReactNode } from "react";
import { TicketPaper } from "@/components/ui/TicketPaper";
import { ErrorNote, Skeleton } from "@/components/ui/States";
import type { Cart } from "@/lib/types";
import { useCart } from "@/state/cart";
import { BudgetMeter } from "./BudgetMeter";
import { RollingRupees } from "./RollingRupees";
import { TicketLines } from "./TicketLines";
import { useTicketChat } from "./useTicketChat";
import { WaitingButton } from "./WaitingButton";

/** The ticket while dishes are still being added and changed. */
export function TicketEditor({ groupControls }: { groupControls: ReactNode }) {
  const { cart, error, reload } = useCart();
  const isEmpty = cart?.items.length === 0;

  return (
    <TicketPaper className="text-lg leading-6">
      <h2 tabIndex={-1} className="text-2xl outline-none wrap-any">{cart ? cart.restaurant_name ?? "New ticket" : "Your ticket"}</h2>
      {error && <div className="mt-4"><ErrorNote message={error} onRetry={() => void reload()} /></div>}
      {!cart && !error && <div className="mt-5"><Skeleton lines={5} label="Loading your ticket" /></div>}
      {cart && (
        <>
          <ColumnHeads />
          <TicketLines items={cart.items} />
          {isEmpty ? <BlankRows /> : <Subtotal cart={cart} />}
          <div className="mt-4 border-t border-rule pt-4 empty:hidden">{groupControls}</div>
          {!isEmpty && <PreviewButton />}
        </>
      )}
    </TicketPaper>
  );
}

/** Printed on every pad, so it is decoration rather than a table heading. */
function ColumnHeads() {
  return (
    <div aria-hidden="true" className="mt-3 grid grid-cols-[2.25rem_1fr_auto] gap-x-1 border-b-2 border-aubergine pb-1 text-aubergine-soft">
      <span>Qty</span><span>Dish</span><span>Rupees</span>
    </div>
  );
}

function BlankRows() {
  return (
    <div>
      <p className="py-3 text-lg leading-snug">Tell Genie what you feel like eating, and it prints here.</p>
      {[1, 2, 3, 4].map((row) => <div key={row} aria-hidden="true" className="h-10 border-t border-dashed border-rule" />)}
    </div>
  );
}

function Subtotal({ cart }: { cart: Cart }) {
  return (
    <div className="mt-4">
      <p className="flex items-center justify-between text-2xl font-bold">Subtotal <RollingRupees amount={cart.subtotal} /></p>
      {cart.budget !== null && <BudgetMeter subtotal={cart.subtotal} budget={cart.budget} />}
    </div>
  );
}

function PreviewButton() {
  const { say, isStreaming } = useTicketChat();
  const noteId = useId();
  return (
    <div className="mt-5">
      <WaitingButton look="main" isWaiting={isStreaming} reasonId={noteId} onPress={() => say("preview")}>Preview order</WaitingButton>
      <p id={noteId} className="mt-2 text-aubergine-soft">
        {isStreaming ? "Wait for Genie to finish replying." : "You check everything before it's placed."}
      </p>
    </div>
  );
}
