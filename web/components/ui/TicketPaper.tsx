import type { ReactNode } from "react";

/** The paper every ticket is printed on: clipped at the top, torn at the bottom.
 *  drop-shadow is on the wrapper because the torn edge is a mask. */
export function TicketPaper({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className="relative drop-shadow-[0_2px_3px_var(--shadow)]">
      <span aria-hidden="true" className="absolute -top-2.5 left-1/2 z-10 h-5 w-16 -translate-x-1/2 rounded-xs bg-brand shadow-[inset_0_-5px_0_var(--shadow)]" />
      <div className={`type-ticket ticket-torn bg-card px-5 pt-6 pb-8 ${className}`}>{children}</div>
    </div>
  );
}
