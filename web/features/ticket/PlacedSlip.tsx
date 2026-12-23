"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { TicketPaper } from "@/components/ui/TicketPaper";
import { rupees } from "@/lib/format";
import type { Order } from "@/lib/types";
import { useChat } from "@/state/chat";
import { useTicketSheet } from "@/state/ticket-sheet";
import { PrintedItems } from "./PrintedItems";
import { Stamp } from "./Stamp";

const TEAR_AFTER_MS = 1300;

/** The slip is stamped, then the kitchen's half is torn off. The stub stays
 *  under the clip with the link to follow the order. */
export function PlacedSlip({ order }: { order: Order }) {
  const { clearPlacedOrder } = useChat();
  const { setOpen } = useTicketSheet();
  const isStill = useReducedMotion();
  const [isTorn, setTorn] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setTorn(true), TEAR_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    // The whole slip jolts when the stamp lands.
    <motion.div animate={{ y: [0, 5, 0] }} transition={{ duration: 0.16, delay: 0.43 }}>
      <div className="relative z-10">
        <TicketPaper>
          <div className="flex justify-center py-4"><Stamp word="Placed" size="text-6xl" /></div>
          <h2 tabIndex={-1} className="mt-2 text-2xl outline-none wrap-any">{order.restaurant_name} has your order</h2>
          <p className="mt-1 text-lg leading-snug">{rupees(order.total)}, arriving in about {order.eta_minutes} minutes.</p>
          <div className="mt-4 grid gap-2">
            <ButtonLink look="main" href={`/orders/${encodeURIComponent(order.id)}`} onClick={() => setOpen(false)} className="text-lg">Track order {order.id}</ButtonLink>
            <Button look="quiet" onClick={clearPlacedOrder}>Start a new ticket</Button>
          </div>
        </TicketPaper>
      </div>
      <AnimatePresence>
        {!isTorn && !isStill && (
          <motion.div aria-hidden="true" className="-mt-2 origin-top-left drop-shadow-[0_2px_3px_rgb(43_18_48/0.18)]"
            exit={{ y: 180, rotate: 7, opacity: 0 }} transition={{ duration: 0.38, ease: [0.5, 0, 0.9, 0.6] }}>
            <div className="type-ticket ticket-torn bg-ticket px-5 pt-5 pb-8"><PrintedItems items={order.items} /></div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
