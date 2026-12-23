"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { motion, useIsPresent } from "motion/react";
import { Icon } from "@/components/ui/Icon";
import { Rail } from "./Rail";
import { TicketContents } from "./TicketContents";

interface TicketSheetProps {
  /** The button at the bottom of the screen that opens the sheet. */
  bar: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  groupControls: ReactNode;
}

/** Phones: the ticket as a bottom sheet over the page.
 *  It is not a <dialog>, because a modal one also silences and covers the
 *  notices, which are how the user hears that a change worked or failed. */
export function TicketSheet({ bar, onClose, groupControls }: TicketSheetProps) {
  const isPresent = useIsPresent();
  const sheet = useRef<HTMLDivElement>(null);

  // While open, the page behind can't be reached. Afterwards focus goes back.
  useEffect(() => {
    if (!isPresent) return;
    const page = bar.current?.closest<HTMLElement>("body > *");
    const before = document.activeElement;
    const button = bar.current;
    if (page) page.inert = true;
    sheet.current?.focus();
    return () => {
      if (page) page.inert = false;
      const target = before instanceof HTMLElement && before !== document.body ? before : button;
      target?.focus();
    };
  }, [isPresent, bar]);

  return createPortal(
    <div className="fixed inset-0 z-40 flex flex-col justify-end lg:hidden"
      onKeyDown={(event) => { if (event.key === "Escape" && !event.defaultPrevented) onClose(); }}>
      <motion.div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-aubergine/50"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div ref={sheet} role="dialog" aria-label="Your ticket" tabIndex={-1}
        className="relative flex max-h-[90dvh] flex-col bg-steel outline-none"
        initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.3 }}>
        <div className="flex items-center justify-between border-b border-rule px-4 py-1">
          <p aria-hidden="true" className="font-semibold">Your ticket</p>
          <button type="button" onClick={onClose} className="-mr-2 flex min-h-11 items-center gap-1.5 px-2 font-semibold"><Icon name="close" />Close</button>
        </div>
        <div className="overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <Rail />
          <TicketContents groupControls={groupControls} />
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
