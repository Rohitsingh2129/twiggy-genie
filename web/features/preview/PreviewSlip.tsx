"use client";

import type { ReactNode } from "react";
import { TicketPaper } from "@/components/ui/TicketPaper";
import { clockTime, rupees } from "@/lib/format";
import type { Alternative, Preview, PreviewProblem } from "@/lib/types";
import { ConfirmButtons } from "./ConfirmButtons";
import { FailedNote, VoidNote } from "./PreviewNotes";
import { PrintedItems } from "./PrintedItems";
import { SafetyReceipt } from "./SafetyReceipt";
import { Stamp } from "./Stamp";
import { usePreviewStatus, type Maker } from "./use-preview-status";

export interface PreviewSlipProps {
  preview: Preview;
  problem: PreviewProblem | null;
  madeBy: Maker;
  /** The preview that replaced this one has its own button on the screen. */
  isNewerInView: boolean;
  isWaiting: boolean;
  onPlace: () => void;
  onRenew: () => void;
  /** Leave it out where the user can already change the cart on the same page. */
  onChange?: () => void;
  /** Replaces the printed list of dishes, for example with ones that can be changed. */
  items?: ReactNode;
}

export function PreviewSlip({ preview, problem, madeBy, isNewerInView, isWaiting, onPlace, onRenew, onChange, items }: PreviewSlipProps) {
  const { seconds, voidReason, failed, canPlace } = usePreviewStatus(preview, { problem, madeBy, isWaiting });

  return (
    <TicketPaper className="text-lg leading-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 tabIndex={-1} className="text-2xl outline-none">Check your order</h2>
        {canPlace && <Countdown seconds={seconds} expiresAt={preview.expires_at} />}
      </div>
      <p className="border-b border-edge pt-1 pb-2 wrap-any">{preview.restaurant_name}</p>
      {voidReason && <VoidNote reason={voidReason} problem={problem} isNewerInView={isNewerInView} isWaiting={isWaiting || problem === "checking"} onRenew={onRenew} />}
      {!voidReason && failed.length > 0 && <FailedNote failed={failed} isWaiting={isWaiting} onChange={onChange} />}
      <div className="relative">
        {items ?? <PrintedItems items={preview.items} isStruck={voidReason !== null} />}
        <p className="flex justify-between py-3 text-2xl font-bold">Total <span className={voidReason ? "line-through decoration-chilli" : ""}>{rupees(preview.total)}</span></p>
        {voidReason && !items && <span className="pointer-events-none absolute inset-0 flex items-center justify-center"><Stamp word="Void" size="text-6xl" /></span>}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-rule pt-3">
        <dt className="text-soft">To</dt><dd className="wrap-any">{preview.address}</dd>
        <dt className="text-soft">Arrives in</dt><dd>About {preview.eta_minutes} minutes</dd>
      </dl>
      <SafetyReceipt checks={preview.checks} />
      {canPlace && preview.alternatives.length > 0 && <Alternatives alternatives={preview.alternatives} />}
      {canPlace && <ConfirmButtons key={preview.confirmation_id} preview={preview} isWaiting={isWaiting} onPlace={onPlace} onChange={onChange} />}
    </TicketPaper>
  );
}

function Alternatives({ alternatives }: { alternatives: Alternative[] }) {
  return (
    <section className="mt-5">
      <h3 className="border-b border-edge pb-1 text-lg">To stay within budget</h3>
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
    <p className={`shrink-0 text-lg ${seconds <= 30 ? "font-bold text-danger" : ""}`}>
      <span className="sr-only">Valid until {clockTime(expiresAt)}</span>
      <span aria-hidden="true">{minutesAndSeconds} left</span>
    </p>
  );
}
