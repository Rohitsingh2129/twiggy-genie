"use client";

import type { Order } from "@/lib/types";
import { useAnnounceStatus } from "./use-announce-status";
import { useOrderStream } from "./use-order-stream";

const NOTE = {
  connecting: "Connecting to live updates",
  live: "Live. This page updates by itself.",
  lost: "Live updates were lost. Reconnecting.",
  ended: "Live updates have ended. Reload the page to check again.",
};

/** Keeps the tracking page current, and says whether it can be trusted. */
export function LiveUpdates({ order, onOrder }: { order: Order; onOrder: (order: Order) => void }) {
  const announceStatus = useAnnounceStatus();
  const connection = useOrderStream(order.id, (next) => {
    if (next.status !== order.status) announceStatus(next);
    onOrder(next);
  });

  return (
    <p role="status" className={`mt-2 flex items-center gap-2 ${connection === "lost" ? "font-semibold text-rani-ink" : "text-aubergine-soft"}`}>
      {connection === "live" && <span aria-hidden="true" className="size-2.5 rounded-full bg-rani" />}
      {NOTE[connection]}
    </p>
  );
}
