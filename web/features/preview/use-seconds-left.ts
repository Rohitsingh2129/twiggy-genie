"use client";

import { useEffect, useState } from "react";
import type { Preview } from "@/lib/types";
import { useNotices } from "@/state/notices";

const WARN_AT = 30;
const secondsUntil = (time: string) => Math.max(0, Math.ceil((Date.parse(time) - Date.now()) / 1000));

/** Counts down to a preview's end. Screen readers hear it once, at 30 seconds. */
export function useSecondsLeft({ expires_at: end, expires_in_seconds }: Preview, isRunning: boolean): number {
  const { announce } = useNotices();
  const [count, setCount] = useState(() => ({ end, seconds: secondsUntil(end) }));

  useEffect(() => {
    if (!isRunning) return;
    const ticking = setInterval(() => setCount({ end, seconds: secondsUntil(end) }), 250);
    const untilWarning = secondsUntil(end) - WARN_AT;
    const warning = untilWarning > 0
      ? setTimeout(() => announce(`${WARN_AT} seconds left to place this order.`), untilWarning * 1000)
      : undefined;
    return () => { clearInterval(ticking); clearTimeout(warning); };
  }, [end, isRunning, announce]);

  // Until the first tick of a new preview, the count still belongs to the old one.
  return count.end === end ? count.seconds : expires_in_seconds;
}
