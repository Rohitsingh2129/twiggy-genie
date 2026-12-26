import type { ReactNode } from "react";

/** For the links and buttons in the bar. */
export const BAR_ITEM = "inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-sm px-2.5 font-semibold hover:bg-on-brand/15";

export function GenieBar({ children }: { children: ReactNode }) {
  return <div className="on-brand-bar flex min-h-14 shrink-0 items-center gap-1 pr-2 pl-4">{children}</div>;
}
