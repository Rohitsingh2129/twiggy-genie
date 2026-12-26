"use client";

import { useEffect, useRef, useState } from "react";
import { PreviewSlip } from "@/features/preview/PreviewSlip";
import { rupees } from "@/lib/format";
import type { Preview } from "@/lib/types";
import { useCart } from "@/state/cart";
import { useChat } from "@/state/chat";
import type { Message } from "@/state/chat-reducer";

interface PreviewPartProps {
  preview: Preview;
  /** It arrived while the user was here. */
  isNew: boolean;
  onSend: (text: string) => void;
}

export function PreviewPart({ preview, isNew, onSend }: PreviewPartProps) {
  const chat = useChat();
  if (preview !== chat.preview) {
    return <p className="text-aubergine-soft">Preview for {rupees(preview.total)}, {whatHappened(chat.messages, preview)}.</p>;
  }
  return <CurrentPreview preview={preview} isNew={isNew} onSend={onSend} />;
}

function CurrentPreview({ preview, isNew, onSend }: PreviewPartProps) {
  const { previewProblem, isStreaming, send, dismissPreview } = useChat();
  const slip = useRef<HTMLDivElement>(null);

  // The button that asked for this preview went away with the old one. When
  // there is a second question it has already taken the focus.
  useEffect(() => {
    if (isNew && document.activeElement === document.body) slip.current?.querySelector("h2")?.focus({ preventScroll: true });
  }, [isNew]);

  // The slip says why at its top, which a narrow panel may have scrolled away.
  const isVoid = useIsVoid(preview);
  const wasStreaming = useRef(isStreaming);
  useEffect(() => { wasStreaming.current = isStreaming; }, [isStreaming]);
  useEffect(() => {
    if (!isVoid || wasStreaming.current || !isOnScreen(slip.current)) return;
    slip.current.scrollIntoView({ block: "start" });
    if (isNew && document.activeElement === document.body) slip.current.querySelector("h2")?.focus({ preventScroll: true });
  }, [isVoid, isNew]);

  return (
    <div ref={slip} className="mt-2.5 scroll-mt-5">
      <PreviewSlip preview={preview} problem={previewProblem} madeBy="genie" isWaiting={isStreaming}
        onPlace={() => send("yes")} onRenew={() => send("preview")}
        onChange={() => { dismissPreview(); onSend("no"); }} />
    </div>
  );
}

/** Only decides when to scroll. The slip itself decides what can be placed. */
function useIsVoid(preview: Preview): boolean {
  const { previewProblem } = useChat();
  const { cart } = useCart();
  const [expired, setExpired] = useState<Preview | null>(null);
  useEffect(() => {
    // A little later than the slip's own clock, which ticks four times a second.
    const timer = setTimeout(() => setExpired(preview), Date.parse(preview.expires_at) - Date.now() + 400);
    return () => clearTimeout(timer);
  }, [preview]);
  return previewProblem !== null || expired === preview || (cart !== null && cart.version > preview.cart_version);
}

function isOnScreen(slip: HTMLElement | null): slip is HTMLElement {
  const area = slip?.closest("[role=region]");
  return Boolean(slip && area && slip.getBoundingClientRect().bottom > area.getBoundingClientRect().top);
}

function whatHappened(messages: Message[], preview: Preview): string {
  const parts = messages.flatMap((message) => message.parts);
  const later = parts.slice(parts.findIndex((part) => part.kind === "preview" && part.preview === preview) + 1);
  const next = later.find((part) => part.kind === "preview" || (part.kind === "order" && part.placed));
  if (!next) return "now closed";
  return next.kind === "order" ? "ordered" : "replaced by a newer one";
}
