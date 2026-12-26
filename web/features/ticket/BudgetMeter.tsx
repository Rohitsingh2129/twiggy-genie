"use client";

import { motion } from "motion/react";
import { Icon } from "@/components/ui/Icon";
import { rupees } from "@/lib/format";

export function BudgetMeter({ subtotal, budget }: { subtotal: number; budget: number }) {
  const over = subtotal - budget;
  const isOver = over > 0;
  const words = isOver ? `${rupees(over)} over your ${rupees(budget)} budget`
    : over === 0 ? `Exactly your ${rupees(budget)} budget`
    : `${rupees(-over)} left of ${rupees(budget)}`;
  // The full width is whichever is larger, so going over shows as a second part.
  const full = Math.max(subtotal, budget, 1);

  return (
    <div className="mt-3">
      <div role="meter" aria-label="Budget used" aria-valuemin={0} aria-valuemax={full} aria-valuenow={subtotal} aria-valuetext={words}
        className="relative h-2.5 overflow-hidden rounded-full bg-well">
        <motion.span className="absolute inset-0 origin-left bg-mango-deep" initial={false} animate={{ scaleX: isOver ? 1 : 0 }} />
        <motion.span className="absolute inset-0 origin-left bg-veg" initial={false} animate={{ scaleX: Math.min(subtotal, budget) / full }} />
        {isOver && <span className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `${(budget / full) * 100}%` }} />}
      </div>
      <p aria-hidden="true" className={`mt-1.5 flex items-center gap-1.5 ${isOver ? "font-semibold text-warn" : "text-soft"}`}>
        {isOver && <Icon name="alert" className="size-4" />}{words}
      </p>
    </div>
  );
}
