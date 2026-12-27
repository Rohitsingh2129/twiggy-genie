"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ButtonLink } from "@/components/ui/Button";
import { TicketPaper } from "@/components/ui/TicketPaper";
import { rupees } from "@/lib/format";
import type { Order } from "@/lib/types";
import { PrintedItems } from "./PrintedItems";
import { Stamp } from "./Stamp";

const TEAR_AFTER_MS = 1300;

interface PlacedSlipProps {
  order: Order;
  isFresh?: boolean;
  /** Null when the order can be tracked with a button beside the slip. */
  trackLook?: "main" | "plain" | null;
}

/** The slip is stamped, then the kitchen's half is torn off. Only a `isFresh`
 *  slip moves, so an old one in the chat doesn't tear again. */
export function PlacedSlip({ order, isFresh = true, trackLook = "main" }: PlacedSlipProps) {
  const isStill = useReducedMotion();
  const [isTorn, setTorn] = useState(!isFresh);

  useEffect(() => {
    if (!isFresh) return;
    const timer = setTimeout(() => setTorn(true), TEAR_AFTER_MS);
    return () => clearTimeout(timer);
  }, [isFresh]);

  return (
    <motion.div initial={false} animate={isFresh ? { y: [0, 5, 0] } : undefined} transition={{ duration: 0.16, delay: 0.43 }}>
      <div className="relative z-10">
        <TicketPaper>
          <div className="flex justify-center py-4"><Stamp word="Placed" size="text-6xl" /></div>
          <h2 tabIndex={-1} className="mt-2 text-2xl outline-none wrap-any">{order.restaurant_name} has your order</h2>
          <div className="mt-3 border-t border-edge"><PrintedItems items={order.items} /></div>
          <p className="mt-3 text-lg leading-snug">{rupees(order.total)}, arriving in about {order.eta_minutes} minutes.</p>
          {trackLook && <ButtonLink look={trackLook} href={`/orders/${encodeURIComponent(order.id)}`} className="mt-4 w-full text-lg">Track order {order.id}</ButtonLink>}
        </TicketPaper>
      </div>
      <AnimatePresence>
        {!isTorn && !isStill && (
          <motion.div aria-hidden="true" className="-mt-2 origin-top-left drop-shadow-[0_2px_3px_var(--shadow)]"
            exit={{ y: 180, rotate: 7, opacity: 0 }} transition={{ duration: 0.38, ease: [0.5, 0, 0.9, 0.6] }}>
            <div className="type-ticket ticket-torn bg-card px-5 pt-5 pb-8"><PrintedItems items={order.items} /></div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
