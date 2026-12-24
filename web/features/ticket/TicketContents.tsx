"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useChat } from "@/state/chat";
import { focusIfLost } from "./focus";
import { PlacedSlip } from "./PlacedSlip";
import { PreviewSlip } from "./PreviewSlip";
import { TicketEditor } from "./TicketEditor";

/** Whichever slip is under the clip now: the placed order, the preview, or the
 *  ticket itself. The desktop panel and the phone sheet both show this. */
export function TicketContents({ groupControls }: { groupControls: ReactNode }) {
  const { preview, placedOrder } = useChat();
  const isStill = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const slip = placedOrder ? `placed ${placedOrder.id}` : preview ? `preview ${preview.confirmation_id}` : "editor";

  // The second question is a new preview, but to the user it is the same slip.
  const isSecondQuestion = !placedOrder && preview !== null && preview.confirmations_received > 0;

  const [firstSlip] = useState(slip);
  const isFed = slip !== firstSlip && !placedOrder && !isSecondQuestion && !isStill;

  const lastSlip = useRef(slip);
  useEffect(() => {
    if (lastSlip.current === slip) return;
    lastSlip.current = slip;
    if (isSecondQuestion) return; // The question takes the focus itself.
    root.current?.parentElement?.scrollTo(0, 0); // the panel or the sheet
    focusIfLost(root.current?.querySelector("h2"));
  }, [slip, isSecondQuestion]);

  return (
    <div ref={root} data-ticket>
      {/* A new key means a new slip, and each one feeds down out of the clip.
          A placed order stays where it is, to be stamped and torn. The slip
          that was there first is already hanging. */}
      <motion.div key={slip} initial={isFed ? { clipPath: "inset(-12px -12px 100% -12px)" } : false}
        animate={placedOrder ? undefined : { clipPath: "inset(-12px -12px -5% -12px)" }} transition={{ duration: 0.38 }}>
        {placedOrder ? <PlacedSlip order={placedOrder} />
          : preview ? <PreviewSlip key={preview.expires_at} preview={preview} />
          : <TicketEditor groupControls={groupControls} />}
      </motion.div>
    </div>
  );
}
