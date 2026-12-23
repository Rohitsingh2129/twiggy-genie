"use client";

import { useCallback } from "react";
import type { Order } from "@/lib/types";
import { useNotices } from "@/state/notices";
import { STATUS_SENTENCE } from "./order-words";

/** Shared by the whole tab, because the tracking page and the OrderWatcher can
 *  follow the same order and each status should be read out once. */
const alreadySaid = new Set<string>();

export function useAnnounceStatus() {
  const { announce } = useNotices();
  return useCallback((order: Order) => {
    const key = `${order.id} ${order.status}`;
    if (alreadySaid.has(key)) return;
    alreadySaid.add(key);
    announce(`${order.restaurant_name}: ${STATUS_SENTENCE[order.status]}.`);
  }, [announce]);
}
