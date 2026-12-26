"use client";

import type { ReactNode } from "react";
import { useIsWide } from "@/lib/use-is-wide";
import { useCart } from "@/state/cart";
import { ChatPanel } from "./ChatPanel";

export function ChatPage({ starters }: { starters: ReactNode }) {
  const isWide = useIsWide();
  const { cart } = useCart();
  const showsCheckout = isWide === true && Boolean(cart?.items.length);
  return <ChatPanel look="page" hasMainAction={showsCheckout} starters={starters} />;
}
