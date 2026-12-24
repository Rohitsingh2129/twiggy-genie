"use client";

import { useEffect, useState } from "react";
import { TicketPaper } from "@/components/ui/TicketPaper";
import { clockTime, rupees } from "@/lib/format";
import type { Alternative, Preview } from "@/lib/types";
import type { ChatState } from "@/state/chat-reducer";
import { useCart } from "@/state/cart";
import { useChat } from "@/state/chat";
import { useNotices } from "@/state/notices";
import { ConfirmButtons } from "./ConfirmButtons";
import { FailedNote, VoidNote } from "./PreviewNotes";
import { PrintedItems } from "./PrintedItems";
import { SafetyReceipt } from "./SafetyReceipt";
import { Stamp } from "./Stamp";
import { useSecondsLeft } from "./useSecondsLeft";
import { useTicketChat } from "./useTicketChat";

const PROBLEM: Record<NonNullable<ChatState["previewProblem"]>, string> = {
  rejected: "Twiggy turned this preview down because it was out of date. Nothing was ordered.",
  checking: "The reply was cut off. Checking whether your order was placed.",
  not_placed: "The reply was cut off, and this order isn't in your orders.",
  unknown: "The reply was cut off, and we couldn't check whether your order was placed. Look in your orders before you try again.",
};

/** The order as the server will place it. Nothing on this slip can be edited. */
export function PreviewSlip({ preview }: { preview: Preview }) {
  const { cart } = useCart();
  const { previewProblem, dismissPreview } = useChat();
  const { say, isStreaming } = useTicketChat();
  const { announce } = useNotices();
  // Newer, not just different: the preview can arrive before the cart it was built from.
  const hasChanged = cart !== null && cart.version > preview.cart_version;
  const seconds = useSecondsLeft(preview.expires_at, !previewProblem && !hasChanged);
  // A yes may be on its way when the clock reaches zero, and the server decides
  // that one. Once expired it stays expired, also while a new preview is fetched.
  const [isExpired, setExpired] = useState(false);
  if (seconds === 0 && !isStreaming && !isExpired) setExpired(true);

  const voidReason = previewProblem ? PROBLEM[previewProblem]
    : hasChanged ? "Your ticket changed after this preview was made, so it can't be placed."
    : isExpired ? "This preview ran out of time, so it can't be placed."
    : preview.checks.length === 0 ? "The server sent no safety checks, so this order can't be placed."
    : null;
  const failed = preview.checks.filter((check) => check.status === "fail");
  const canPlace = !voidReason && failed.length === 0;

  useEffect(() => {
    if (isExpired) announce("The preview ran out of time, so it can't be placed.");
  }, [isExpired, announce]);
  useEffect(() => {
    if (previewProblem && previewProblem !== "rejected") announce(PROBLEM[previewProblem]);
  }, [previewProblem, announce]);

  const changeSomething = () => { dismissPreview(); say("no"); };

  return (
    <TicketPaper className="text-lg leading-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 tabIndex={-1} className="text-2xl outline-none">Check your order</h2>
        {canPlace && <Countdown seconds={seconds} expiresAt={preview.expires_at} />}
      </div>
      <p className="border-b-2 border-aubergine pt-1 pb-2 text-lg wrap-any">{preview.restaurant_name}</p>
      {voidReason && <VoidNote reason={voidReason} isChecking={previewProblem === "checking"} onBack={dismissPreview} />}
      {!voidReason && failed.length > 0 && <FailedNote failed={failed} onChange={changeSomething} />}
      <div className="relative">
        <PrintedItems items={preview.items} isStruck={voidReason !== null} />
        <p className="flex justify-between py-3 text-2xl font-bold">Total <span className={voidReason ? "line-through decoration-rani" : ""}>{rupees(preview.total)}</span></p>
        {voidReason && <span className="pointer-events-none absolute inset-0 flex items-center justify-center"><Stamp word="Void" size="text-6xl" /></span>}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-rule pt-3">
        <dt className="text-aubergine-soft">To</dt><dd className="wrap-any">{preview.address}</dd>
        <dt className="text-aubergine-soft">Arrives in</dt><dd>About {preview.eta_minutes} minutes</dd>
      </dl>
      <SafetyReceipt checks={preview.checks} />
      {canPlace && preview.alternatives.length > 0 && <Alternatives alternatives={preview.alternatives} />}
      {canPlace && <ConfirmButtons preview={preview} onChange={changeSomething} />}
    </TicketPaper>
  );
}

/** Swaps the server worked out. To use one, the user tells Genie. */
function Alternatives({ alternatives }: { alternatives: Alternative[] }) {
  return (
    <section className="mt-5">
      <h3 className="border-b-2 border-aubergine pb-1 text-lg">To stay within budget</h3>
      <ul>
        {alternatives.map(({ dish_id, name, quantity, replaces, new_total }) => (
          <li key={dish_id} className="border-b border-dashed border-rule py-2 leading-snug wrap-any">
            {quantity} × <span className="font-semibold">{name}</span> instead of {replaces.name}. New total {rupees(new_total)}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Countdown({ seconds, expiresAt }: { seconds: number; expiresAt: string }) {
  const minutesAndSeconds = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <p className={`shrink-0 text-lg ${seconds <= 30 ? "font-bold text-rani-ink" : ""}`}>
      <span className="sr-only">Valid until {clockTime(expiresAt)}</span>
      <span aria-hidden="true">{minutesAndSeconds} left</span>
    </p>
  );
}
