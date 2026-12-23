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
  const { placedOrder } = useChat();
  const [followed, setFollowed] = useState<Order[]>([]);

  // placedOrder is cleared when the ticket is torn off, so keep our own copy.
  if (placedOrder && !followed.some((order) => order.id === placedOrder.id)) {
    setFollowed([...followed, placedOrder]);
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
