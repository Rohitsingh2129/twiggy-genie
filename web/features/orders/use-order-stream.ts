"use client";

import { useEffect, useRef, useState } from "react";
import { api, RequestError } from "@/lib/api";
import { readEvents } from "@/lib/sse";
import type { Order } from "@/lib/types";

const FIRST_DELAY = 1_000;
const LONGEST_DELAY = 30_000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Follows one order until it is finished. After a drop it connects again,
 *  waiting twice as long each time. The server repeats the current order on
 *  every connection, so nothing is lost in between. */
export function useOrderStream(orderId: string, onOrder: (order: Order) => void) {
  const [connection, setConnection] = useState<"connecting" | "live" | "lost" | "ended">("connecting");
  const latestOnOrder = useRef(onOrder);
  useEffect(() => { latestOnOrder.current = onOrder; });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function follow() {
      let delay = FIRST_DELAY;
      while (!signal.aborted) {
        try {
          const response = await api.orderEvents(orderId, signal);
          for await (const event of readEvents(response)) {
            if (signal.aborted) return;
            if (event.type === "done") return setConnection("ended");
            if (event.type !== "order") continue;
            setConnection("live");
            delay = FIRST_DELAY;
            latestOnOrder.current(event.order);
          }
        } catch (error) {
          // A 4xx answer, such as "order not found", will not change by asking again.
          if (error instanceof RequestError && error.status >= 400 && error.status < 500) return setConnection("ended");
        }
        if (signal.aborted) return;
        setConnection("lost");
        await wait(delay);
        delay = Math.min(delay * 2, LONGEST_DELAY);
      }
    }

    void follow();
    return () => controller.abort();
  }, [orderId]);

  return connection;
}
