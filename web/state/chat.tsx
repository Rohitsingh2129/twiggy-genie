"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from "react";
import { api, messageOf } from "@/lib/api";
import { findOutcome } from "@/lib/find-outcome";
import { plural } from "@/lib/format";
import { readEvents } from "@/lib/sse";
import type { ChatEvent, Order } from "@/lib/types";
import { useCart } from "./cart";
import { chatReducer, emptyChat, type ChatState } from "./chat-reducer";
import { useNotices } from "./notices";

interface ChatActions {
  /** Ignored while a reply is still streaming. */
  send: (text: string) => void;
  stop: () => void;
  /** Sends the last message again and replaces the failed reply. */
  retry: () => void;
  startOver: () => void;
  pushOrderUpdate: (order: Order) => void;
  dismissPreview: () => void;
  /** Checkout made a newer preview, so Genie's no longer counts. */
  outdatePreview: () => void;
  /** Checkout placed a newer order, so Genie's is no longer the last one. */
  outdateOrder: () => void;
}
const ChatContext = createContext<(ChatState & ChatActions) | null>(null);

export function useChat(): ChatState & ChatActions {
  const value = useContext(ChatContext);
  if (!value) throw new Error("useChat needs ChatProvider");
  return value;
}

/** What a screen reader hears once the reply is complete. */
function spokenPart(event: ChatEvent): string {
  switch (event.type) {
    case "text_delta": return event.text;
    case "clarify": return ` ${event.question} Options: ${event.options.join(", ")}.`;
    case "dishes": return ` ${plural(event.dishes.length, "option")} listed.`;
    case "error": return ` ${event.message}`;
    default: return "";
  }
}

/** Restates the expiry in this device's own time, in case its clock is wrong. */
function onLocalClock(event: ChatEvent): ChatEvent {
  if (event.type !== "preview") return event;
  return { ...event, expires_at: new Date(Date.now() + event.expires_in_seconds * 1000).toISOString() };
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(chatReducer, emptyChat);
  const { receive, reload } = useCart();
  const { announce } = useNotices();
  const conversationId = useRef<string>(undefined);
  const lastText = useRef("");
  const lastPreviewSent = useRef<string>(undefined);
  const request = useRef<AbortController>(null);

  // Lets run() read the preview that is on the screen when a message is sent.
  const latest = useRef(state);
  useEffect(() => { latest.current = state; });
  useEffect(() => () => request.current?.abort(), []);

  const run = useCallback(async (text: string, isRetry = false) => {
    const controller = new AbortController();
    request.current = controller;
    conversationId.current ??= crypto.randomUUID();
    const { preview, previewProblem } = latest.current;
    // Repeating the first yes must not also answer the second question.
    const isShown = preview && !previewProblem && (!isRetry || preview.confirmation_id === lastPreviewSent.current);
    const shown_preview = isShown
      ? { confirmation_id: preview.confirmation_id, confirmations_received: preview.confirmations_received } : undefined;
    const sentPreviewId = shown_preview?.confirmation_id;
    lastPreviewSent.current = sentPreviewId;
    let spoken = "";
    let isDone = false;
    try {
      const response = await api.chat({ conversation_id: conversationId.current, message: text, shown_preview }, controller.signal);
      for await (const event of readEvents(response)) {
        if (controller.signal.aborted) break;
        if (event.type === "done") { isDone = true; break; }
        if (event.type === "cart") receive(event.cart);
        spoken += spokenPart(event);
        dispatch({ type: "event", event: onLocalClock(event) });
      }
      if (!isDone && !controller.signal.aborted) throw new Error("The stream ended early");
      dispatch({ type: "end", state: isDone ? "done" : "stopped", sentPreviewId });
      if (isDone) announce(`Genie: ${spoken}`);
    } catch (error) {
      if (controller.signal.aborted) return dispatch({ type: "end", state: "stopped", sentPreviewId });
      const message = error instanceof Error && error.message === "The stream ended early"
        ? "The connection dropped before Genie finished." : messageOf(error);
      dispatch({ type: "end", state: "failed", message, sentPreviewId });
      announce(message);
    } finally {
      if (request.current === controller) request.current = null;
      // The server may have changed the cart before the reply was cut short.
      if (!isDone) void reload();
      if (!isDone && sentPreviewId) {
        dispatch({ type: "outcome", order: await findOutcome(sentPreviewId) });
        void reload();
      }
    }
  }, [announce, receive, reload]);

  const send = useCallback((text: string) => {
    const message = text.trim();
    if (!message || request.current) return;
    lastText.current = message;
    dispatch({ type: "ask", id: crypto.randomUUID(), text: message });
    void run(message);
  }, [run]);

  const retry = useCallback(() => {
    if (!lastText.current || request.current) return;
    dispatch({ type: "retry", id: crypto.randomUUID() });
    void run(lastText.current, true);
  }, [run]);

  const stop = useCallback(() => request.current?.abort(), []);
  const startOver = useCallback(() => {
    request.current?.abort();
    conversationId.current = undefined;
    dispatch({ type: "reset" });
  }, []);
  const pushOrderUpdate = useCallback((order: Order) => dispatch({ type: "order_update", id: `${order.id}-${order.status}`, order }), []);
  const dismissPreview = useCallback(() => dispatch({ type: "dismiss_preview" }), []);
  const outdatePreview = useCallback(() => dispatch({ type: "outdate_preview" }), []);
  const outdateOrder = useCallback(() => dispatch({ type: "outdate_order" }), []);

  const value = useMemo(
    () => ({ ...state, send, stop, retry, startOver, pushOrderUpdate, dismissPreview, outdatePreview, outdateOrder }),
    [state, send, stop, retry, startOver, pushOrderUpdate, dismissPreview, outdatePreview, outdateOrder],
  );
  return <ChatContext value={value}>{children}</ChatContext>;
}
