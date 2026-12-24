"use client";

import { useEffect, useRef, useState } from "react";
import { rupees } from "@/lib/format";
import type { ExtraReason, Preview } from "@/lib/types";
import { focusIfLost } from "./focus";
import { useTicketChat } from "./useTicketChat";
import { WaitingButton } from "./WaitingButton";

const REASON: Record<ExtraReason, string> = { large_order: "above ₹2,000", over_budget: "over your budget" };

/** The ways on from a valid preview with no failed check. */
export function ConfirmButtons({ preview, onChange }: { preview: Preview; onChange: () => void }) {
  const { say, isStreaming } = useTicketChat();
  const isSecondTime = preview.requires_extra_confirmation && preview.confirmations_received >= 1;

  return (
    <div className="mt-5 grid gap-3">
      {isSecondTime ? <SecondConfirmation total={preview.total} /> : (
        <>
          <WaitingButton look="main" isWaiting={isStreaming} onPress={() => say("yes")}>Place order</WaitingButton>
          {preview.requires_extra_confirmation && <p>This order is {preview.extra_reasons.map((reason) => REASON[reason]).join(" and ")}, so we&apos;ll ask you twice.</p>}
        </>
      )}
      <WaitingButton isWaiting={isStreaming} onPress={onChange}>Change something</WaitingButton>
    </div>
  );
}

/** A second button in the same place as the first. It ignores presses until
 *  shortly after the reply ends, so a double click can't confirm twice. */
function SecondConfirmation({ total }: { total: number }) {
  const { say, isStreaming } = useTicketChat();
  const [isReady, setReady] = useState(false);
  const question = useRef<HTMLHeadingElement>(null);

  useEffect(() => focusIfLost(question.current), []);
  useEffect(() => {
    if (isStreaming) return;
    const timer = setTimeout(() => setReady(true), 700);
    return () => clearTimeout(timer);
  }, [isStreaming]);

  return (
    <div className="grid gap-3 border-l-4 border-turmeric bg-turmeric-wash p-3">
      <h3 ref={question} tabIndex={-1} className="text-xl outline-none">This order is {rupees(total)}. Place it?</h3>
      <WaitingButton look="main" isWaiting={isStreaming || !isReady} onPress={() => say("yes")}>
        Yes, place the {rupees(total)} order
      </WaitingButton>
    </div>
  );
}
