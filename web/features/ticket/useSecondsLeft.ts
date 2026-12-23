"use client";

import { useEffect, useState } from "react";
import { useNotices } from "@/state/notices";

const WARN_AT = 30;
const secondsUntil = (time: string) => Math.max(0, Math.ceil((Date.parse(time) - Date.now()) / 1000));

/** Counts down to a server time. Screen readers hear it once, at 30 seconds. */
export function useSecondsLeft(expiresAt: string, isRunning: boolean): number {
  const { announce } = useNotices();
  const [seconds, setSeconds] = useState(() => secondsUntil(expiresAt));

  useEffect(() => {
    if (!isRunning) return;
    const ticking = setInterval(() => setSeconds(secondsUntil(expiresAt)), 250);
    const untilWarning = secondsUntil(expiresAt) - WARN_AT;
    const warning = untilWarning > 0
      ? setTimeout(() => announce(`${WARN_AT} seconds left to place this order.`), untilWarning * 1000)
      : undefined;
    return () => { clearInterval(ticking); clearTimeout(warning); };
  }, [expiresAt, isRunning, announce]);

  return seconds;
}
