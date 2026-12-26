"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { focusMain } from "@/lib/focus-main";
import { Rail } from "./Rail";
import { TicketEditor } from "./TicketEditor";

/** The cart, hanging beside the page on desktop. It scrolls on its own, and it
 *  is only there while the cart has dishes. */
export function TicketPanel({ groupControls }: { groupControls: ReactNode }) {
  const column = useRef<HTMLElement>(null);

  // A layout effect cleans up before the column leaves the page, so it can still
  // see that the focus was inside, for example on the last dish's Remove button.
  useLayoutEffect(() => {
    const element = column.current;
    return () => { if (element?.contains(document.activeElement)) focusMain(); };
  }, []);

  return (
    <aside ref={column} aria-label="Your cart" data-ticket className="w-96 shrink-0 overflow-x-hidden overflow-y-auto border-l border-rule px-6 pb-8">
      <Rail />
      <TicketEditor groupControls={groupControls} />
    </aside>
  );
}
