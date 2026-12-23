"use client";

import { useEffect, useRef } from "react";
import type { Message } from "@/state/chat-reducer";
import { useCart } from "@/state/cart";
import { useChat } from "@/state/chat";
import { useTicketSheet } from "@/state/ticket-sheet";
import { useIsWide } from "./useIsWide";
import { SAY } from "./useTicketChat";

/** True when the sheet asked for something and the answer is only in the chat,
 *  for example "I need a delivery address first". */
function answerIsInChat(messages: Message[]): boolean {
  const reply = messages.findLast((message) => message.from === "genie");
  const asked = messages.findLast((message) => message.from === "user")?.parts[0];
  if (asked?.kind !== "text" || (asked.text !== SAY.preview && asked.text !== SAY.yes)) return false;
  return !reply?.parts.some((part) => part.kind === "preview" || part.kind === "order"
    || (part.kind === "problem" && part.code.startsWith("preview_")));
}

/** Opens and closes the phone sheet to follow the chat. */
export function useSheetFollowsChat(): void {
  const { preview, previewProblem, placedOrder, isStreaming, messages } = useChat();
  const { setOpen } = useTicketSheet();
  const isWide = useIsWide();
  const news = placedOrder ? placedOrder.id : preview ? `${preview.confirmation_id} ${preview.confirmations_received}` : null;

  useEffect(() => { if (news && isWide === false) setOpen(true); }, [news, isWide, setOpen]);

  const wasStreaming = useRef(false);
  useEffect(() => {
    if (wasStreaming.current && !isStreaming && !previewProblem && answerIsInChat(messages)) setOpen(false);
    wasStreaming.current = isStreaming;
  }, [isStreaming, previewProblem, messages, setOpen]);
}

/** Puts the placed order away once the emptied ticket gets a new dish. */
export function useNewTicketAfterOrder(): void {
  const { cart } = useCart();
  const { placedOrder, clearPlacedOrder } = useChat();
  const hasBeenEmpty = useRef(false);
  const count = cart?.items.length ?? 0;

  useEffect(() => {
    if (!placedOrder) hasBeenEmpty.current = false;
    else if (count === 0) hasBeenEmpty.current = true;
    else if (hasBeenEmpty.current) clearPlacedOrder();
  }, [placedOrder, count, clearPlacedOrder]);
}
