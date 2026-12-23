"use client";

import { AnimatePresence, motion } from "motion/react";

/** A printed number. When it changes, the new one lands in wet rani ink with a
 *  blot behind it, then dries to aubergine. */
export function InkNumber({ value }: { value: number }) {
  return (
    <span className="relative inline-block">
      <AnimatePresence initial={false}>
        <motion.span key={`blot-${value}`} aria-hidden="true"
          className="absolute -inset-x-2 inset-y-0 rounded-[48%_52%_60%_40%/55%_45%_52%_48%] bg-rani"
          initial={{ scale: 0.3, opacity: 0.45 }} animate={{ scale: 1.25, opacity: 0 }} transition={{ duration: 0.38 }} />
        <motion.span key={value} className="relative inline-block"
          initial={{ scale: 1.5, color: "#d6246e" }} animate={{ scale: 1, color: "#2b1230" }} transition={{ duration: 0.38 }}>
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
