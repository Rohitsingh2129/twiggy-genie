"use client";

import { useCallback, useEffect, useState } from "react";
import { useCart } from "@/state/cart";
import { useCheckout } from "@/state/checkout";

const SETTLE_MS = 600;
type Step = "opening" | "changed" | "fetching" | null;

/** Makes a preview when checkout opens and after the user's own changes there.
 *  Changes from anywhere else never do: those need a press of a button. */
export function useAutoPreview() {
  const { cart, busyDish, reload } = useCart();
  const { preview, problem, failure, isBusy, isPlacing, makePreview } = useCheckout();
  const [step, setStep] = useState<Step>("opening");
  const hasItems = Boolean(cart?.items.length);
  const isDue = step === "opening" || step === "changed";
  const isIdle = cart !== null && busyDish === null && !isBusy && !isPlacing;
  // After "unknown" a new preview would hide the advice to look in the orders first.
  if (isDue && isIdle && (!hasItems || problem === "unknown")) setStep(null);

  useEffect(() => {
    if (!isDue || !isIdle || !hasItems) return;
    // The timer also keeps React's double effects in development to one request.
    const timer = setTimeout(() => {
      setStep("fetching");
      void makePreview().then(() => setStep((now) => (now === "fetching" ? null : now)));
    }, step === "changed" ? SETTLE_MS : 0);
    return () => clearTimeout(timer);
  }, [step, isDue, isIdle, hasItems, makePreview]);

  // The reply to a change was lost, or another tab changed the cart.
  const isCartBehind = failure?.code === "cart_empty" || (cart !== null && preview !== null && cart.version < preview.cart_version);
  useEffect(() => { if (isCartBehind) void reload(); }, [isCartBehind, reload]);

  const refreshAfterChange = useCallback(() => setStep("changed"), []);
  return { isUpdating: step !== null, refreshAfterChange };
}
