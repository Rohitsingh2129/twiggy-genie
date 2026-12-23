"use client";

import type { ReactNode } from "react";
import { Rail } from "./Rail";
import { TicketContents } from "./TicketContents";
import { useIsWide } from "./useIsWide";

/** Desktop: the ticket hangs beside the page and scrolls on its own. */
export function TicketPanel({ groupControls }: { groupControls: ReactNode }) {
  const isWide = useIsWide();
  return (
    <aside aria-label="Your ticket" className="hidden w-96 shrink-0 overflow-x-hidden overflow-y-auto border-l border-rule px-6 pb-8 lg:block">
      <Rail />
      {isWide !== false && <TicketContents groupControls={groupControls} />}
    </aside>
  );
}
