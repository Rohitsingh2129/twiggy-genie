"use client";

import { useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useChat } from "@/state/chat";

/** The exact words the contract gives to the ticket's buttons. */
export const SAY = { preview: "preview my order", yes: "yes", no: "no" } as const;

/** Sends a ticket button to the chat, and shows the chat so the reply is seen. */
export function useTicketChat() {
  const { send, isStreaming } = useChat();
  const router = useRouter();
  const pathname = usePathname();

  const say = useCallback((words: keyof typeof SAY) => {
    if (pathname !== "/chat") router.push("/chat");
    send(SAY[words]);
  }, [pathname, router, send]);

  return { say, isStreaming };
}
