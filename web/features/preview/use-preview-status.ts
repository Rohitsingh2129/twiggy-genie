"use client";

import { useEffect, useState } from "react";
import type { Preview, PreviewProblem, SafetyCheck } from "@/lib/types";
import { useCart } from "@/state/cart";
import { useNotices } from "@/state/notices";
import { useSecondsLeft } from "./use-seconds-left";

export type Maker = "genie" | "checkout";

const PROBLEM: Record<Exclude<PreviewProblem, "replaced">, string> = {
  rejected: "Twiggy turned this preview down because it was out of date. Nothing was ordered.",
  checking: "The reply was cut off. Checking whether your order was placed.",
  not_placed: "The reply was cut off. This order isn't in your orders, so get a new preview to be safe.",
  unknown: "The reply was cut off, and we couldn't check whether your order was placed. Look in your orders before you try again.",
};
const REPLACED: Record<Maker, string> = {
  genie: "Checkout made a newer preview, so this one is out of date.",
  checkout: "Genie made a newer preview, so this one is out of date.",
};

export interface PreviewStatus {
  seconds: number;
  voidReason: string | null;
  failed: SafetyCheck[];
  canPlace: boolean;
}

/** Whether a preview can still be placed. `isWaiting` is true while a yes may be
 *  on its way: the server decides that one, so the clock doesn't void it. */
export function usePreviewStatus(preview: Preview, { problem, madeBy, isWaiting }: { problem: PreviewProblem | null; madeBy: Maker; isWaiting: boolean }): PreviewStatus {
  const { cart } = useCart();
  const { announce } = useNotices();
  // Newer, not just different: the preview can arrive before the cart it was built from.
  const hasChanged = cart !== null && cart.version > preview.cart_version;
  const seconds = useSecondsLeft(preview, !problem && !hasChanged);
  // Once expired it stays expired, also while a new preview is fetched.
  const [expiredId, setExpiredId] = useState<string | null>(null);
  const id = preview.confirmation_id;
  if (seconds === 0 && !isWaiting && expiredId !== id) setExpiredId(id);
  const isExpired = expiredId === id;

  const problemText = problem && (problem === "replaced" ? REPLACED[madeBy] : PROBLEM[problem]);
  const voidReason = problemText ? problemText
    : hasChanged ? "Your cart changed after this preview was made, so it can't be placed."
    : isExpired ? "This preview ran out of time, so it can't be placed."
    : preview.checks.length === 0 ? "The server sent no safety checks, so this order can't be placed."
    : null;
  const failed = preview.checks.filter((check) => check.status === "fail");

  useEffect(() => { if (isExpired) announce("The preview ran out of time, so it can't be placed."); }, [isExpired, announce]);
  useEffect(() => { if (problemText && problem !== "rejected") announce(problemText); }, [problem, problemText, announce]);

  return { seconds, voidReason, failed, canPlace: !voidReason && failed.length === 0 };
}
