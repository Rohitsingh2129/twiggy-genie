"use client";

import { useEffect, useState } from "react";
import type { Preview } from "@/lib/types";
import { useCart } from "@/state/cart";
import { useChat } from "@/state/chat";

/** Only for what happens around Genie's preview, such as scrolling to it. The
 *  slip itself decides what can be placed. */
export function useIsVoid(preview: Preview | null): boolean {
  const { previewProblem } = useChat();
  const { cart } = useCart();
  const [expired, setExpired] = useState<Preview | null>(null);
  useEffect(() => {
    if (!preview) return;
    // A little later than the slip's own clock, which ticks four times a second.
    const timer = setTimeout(() => setExpired(preview), Date.parse(preview.expires_at) - Date.now() + 400);
    return () => clearTimeout(timer);
  }, [preview]);
  return preview !== null && (previewProblem !== null || expired === preview || (cart !== null && cart.version > preview.cart_version));
}
