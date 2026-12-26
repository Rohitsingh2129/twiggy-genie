"use client";

import { useRef, useState } from "react";
import type { Order } from "@/lib/types";
import { useChat } from "@/state/chat";
import { useAnnounceStatus } from "./use-announce-status";
import { useOrderStream } from "./use-order-stream";

const MOST_AT_ONCE = 2;

/** Follows the newest orders placed in this session and reports it in the chat.
 *  Mounted once in the app layout. Shows nothing itself. */
export function OrderWatcher() {
  const { messages } = useChat();
  const [followed, setFollowed] = useState<Order[]>([]);

  const placedOrder = messages.flatMap((message) => message.parts).findLast((part) => part.kind === "order" && part.placed);

  // A new chat clears the messages, so keep our own copy.
  if (placedOrder?.kind === "order" && !followed.some((order) => order.id === placedOrder.order.id)) {
    setFollowed([...followed, placedOrder.order]);
  }
  // Each one holds a connection open, and browsers allow about six per site.
  return followed.slice(-MOST_AT_ONCE).map((order) => <FollowOrder key={order.id} order={order} />);
}

function FollowOrder({ order }: { order: Order }) {
  const { pushOrderUpdate } = useChat();
  const announceStatus = useAnnounceStatus();
  const lastStatus = useRef(order.status);

  useOrderStream(order.id, (next) => {
    if (next.status === lastStatus.current) return;
    lastStatus.current = next.status;
    pushOrderUpdate(next);
    announceStatus(next);
  });
  return null;
}
