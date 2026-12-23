"use client";

import { motion } from "motion/react";
import { rupees } from "@/lib/format";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** A strip of 0 to 9 that slides until the right digit shows. */
function Digit({ digit }: { digit: number }) {
  return (
    <span className="inline-block h-[1em] overflow-hidden">
      <motion.span className="block" initial={false} animate={{ y: `${-digit}em` }} transition={{ duration: 0.38 }}>
        {DIGITS.map((it) => <span key={it} className="block h-[1em]">{it}</span>)}
      </motion.span>
    </span>
  );
}

/** An amount that rolls like a till. Screen readers only get the final value. */
export function RollingRupees({ amount }: { amount: number }) {
  const characters = [...rupees(amount)];
  return (
    <span className="inline-flex">
      <span className="sr-only">{rupees(amount)}</span>
      <span aria-hidden="true" className="inline-flex leading-none">
        {characters.map((character, i) => {
          // Counted from the right, so units stay units when the amount grows.
          const place = characters.length - i;
          return /\d/.test(character)
            ? <Digit key={place} digit={Number(character)} />
            : <span key={`${place}${character}`} className="block h-[1em]">{character}</span>;
        })}
      </span>
    </span>
  );
}
