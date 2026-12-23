"use client";

import { useId } from "react";
import { motion } from "motion/react";

/** A rubber stamp. Decorative: the same words are always in the text nearby. */
export function Stamp({ word, size = "text-4xl" }: { word: string; size?: string }) {
  const roughEdge = useId();
  return (
    <motion.span aria-hidden="true" style={{ filter: `url(#${roughEdge})` }}
      className={`inline-block border-4 border-rani px-3 pt-1.5 leading-none font-extrabold text-rani ${size}`}
      initial={{ scale: 2.2, opacity: 0, rotate: -14 }} animate={{ scale: 1, opacity: 1, rotate: -7 }}
      transition={{ duration: 0.2, delay: 0.25, ease: [0.6, 0, 0.9, 0.4] }}>
      {/* Pushes the edges about by a pixel, like uneven ink. */}
      <svg className="absolute size-0">
        <filter id={roughEdge}>
          <feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves="2" />
          <feDisplacementMap in="SourceGraphic" scale="2.5" />
        </filter>
      </svg>
      {word}
    </motion.span>
  );
}
