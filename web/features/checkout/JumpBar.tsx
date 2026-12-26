"use client";

import { Icon } from "@/components/ui/Icon";
import { rupees } from "@/lib/format";

interface JumpBarProps {
  /** Null when the order can't be placed as it is. */
  total: number | null;
  isUpdating: boolean;
  onPress: () => void;
}

/** In one column the slip comes after the dishes. This stays at the bottom of
 *  the screen until the slip is reached. */
export function JumpBar({ total, isUpdating, onPress }: JumpBarProps) {
  return (
    <button type="button" onClick={onPress}
      className="sticky bottom-0 z-10 -mx-4 flex min-h-14 items-center justify-between gap-3 bg-aubergine px-4 text-left text-white focus-visible:-outline-offset-4 focus-visible:outline-white @4xl:hidden">
      <span className="font-bold tabular">{isUpdating ? "Updating the total" : total === null ? "Not ready to place" : `Total ${rupees(total)}`}</span>
      <span className="flex items-center gap-1 font-semibold whitespace-nowrap">{total === null && !isUpdating ? "See why" : "Check and place"}<Icon name="chevron" className="size-4 rotate-90" /></span>
    </button>
  );
}
