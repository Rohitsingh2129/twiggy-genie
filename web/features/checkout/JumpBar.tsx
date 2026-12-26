"use client";

import { Icon } from "@/components/ui/Icon";
import { rupees } from "@/lib/format";

interface JumpBarProps {
  /** Null when the order can't be placed as it is. */
  total: number | null;
  isUpdating: boolean;
  /** Genie made a newer preview, so a press gets a new one here. */
  isReplaced: boolean;
  onPress: () => void;
}

/** In one column the slip comes after the dishes. This stays at the bottom of
 *  the screen until the slip is reached. */
export function JumpBar({ total, isUpdating, isReplaced, onPress }: JumpBarProps) {
  const [state, action] = isUpdating ? ["Updating the total", "Check and place"]
    : isReplaced ? ["Preview out of date", "Get a new preview"]
    : total === null ? ["Not ready to place", "See why"]
    : [`Total ${rupees(total)}`, "Check and place"];
  return (
    <button type="button" onClick={onPress}
      className="sticky bottom-0 z-10 -mx-4 flex min-h-14 items-center justify-between gap-3 bg-brand px-4 text-left text-on-brand focus-visible:-outline-offset-4 focus-visible:outline-mango @4xl:hidden">
      <span className="font-bold tabular">{state}</span>
      <span className="flex items-center gap-1 font-semibold whitespace-nowrap">{action}<Icon name="chevron" className="size-4 rotate-90" /></span>
    </button>
  );
}
