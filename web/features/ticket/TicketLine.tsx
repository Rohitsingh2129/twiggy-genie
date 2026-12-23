"use client";

import { useEffect, useRef } from "react";
import { motion, steps, useIsPresent, useReducedMotion } from "motion/react";
import { VegMark } from "@/components/ui/DishMarks";
import { rupees } from "@/lib/format";
import type { CartItem } from "@/lib/types";
import { useCart } from "@/state/cart";
import { InkNumber } from "./InkNumber";
import { QuantityStepper } from "./QuantityStepper";

// The negative insets leave room for focus rings once the line is printed.
const UNPRINTED = "inset(-5px 100% -5px -5px)";
const PRINTED = "inset(-5px -2% -5px -5px)";

/** Moves focus to the next line, the one before, or the ticket's heading. */
function leaveLine(row: HTMLLIElement) {
  const ticket = row.closest("[data-ticket]");
  const buttons = [...(ticket?.querySelectorAll<HTMLElement>("[data-remove]") ?? [])];
  const here = buttons.findIndex((button) => row.contains(button));
  (buttons[here + 1] ?? buttons[here - 1] ?? ticket?.querySelector<HTMLElement>("h2"))?.focus();
}

/** One dish. It prints from left to right, and is struck out before it leaves. */
export function TicketLine({ item, delay }: { item: CartItem; delay: number }) {
  const { busyDish, setQuantity, remove } = useCart();
  const isPresent = useIsPresent();
  const isStill = useReducedMotion();
  const row = useRef<HTMLLIElement>(null);
  const isBusy = busyDish === item.dish_id;
  const spokenName = item.person ? `${item.name} for ${item.person.name}` : item.name;

  useEffect(() => {
    if (!isPresent && row.current?.contains(document.activeElement)) leaveLine(row.current);
  }, [isPresent]);

  return (
    <motion.li ref={row} aria-hidden={!isPresent}
      initial={{ height: 0, clipPath: isStill ? PRINTED : UNPRINTED }}
      animate={{ height: "auto", clipPath: PRINTED }}
      exit={{ height: 0, opacity: 0, transition: { duration: 0.16, delay: 0.24 } }}
      transition={{ height: { duration: 0.12, delay }, clipPath: { duration: 0.32, delay: delay + 0.05, ease: steps(16) } }}
      className={`border-b border-dashed border-rule ${isPresent ? "" : "overflow-hidden text-aubergine-soft"}`}>
      <div className="grid grid-cols-[2.25rem_1fr_auto] gap-x-1 py-3">
        <span className="text-2xl leading-6 font-bold"><InkNumber value={item.quantity} /></span>
        <h3 className="min-w-0 text-xl leading-6 font-semibold wrap-any">
          <span className={`bg-[linear-gradient(var(--color-rani),var(--color-rani))] bg-[position:0_55%] bg-no-repeat transition-[background-size] duration-200 ${isPresent ? "bg-[length:0%_2px]" : "bg-[length:100%_2px]"}`}>{item.name}</span>
        </h3>
        <span className="pl-2 text-xl leading-6 font-semibold">{rupees(item.line_total)}</span>
        <p className="col-start-2 col-end-4 mt-1 flex flex-wrap gap-x-3 text-aubergine-soft">
          <VegMark type={item.veg_type} />
          {item.quantity > 1 && <span>{rupees(item.price)} each</span>}
        </p>
        <div className="col-start-2 col-end-4 mt-2 flex items-center justify-between">
          <QuantityStepper name={spokenName} quantity={item.quantity} onChange={(quantity) => { if (!isBusy) void setQuantity(item, quantity); }} />
          <button type="button" data-remove aria-label={`Remove ${spokenName}`} aria-disabled={isBusy} onClick={() => { if (!isBusy) void remove(item); }}
            className="-mr-2 min-h-11 px-2 underline decoration-edge underline-offset-4 hover:decoration-aubergine">Remove</button>
        </div>
      </div>
    </motion.li>
  );
}
