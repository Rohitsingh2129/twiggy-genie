"use client";

import { motion } from "motion/react";
import { ORDER_STEPS, type OrderStatus } from "@/lib/types";

/** Drawing units. Tiffin.tsx uses them as pixels to line its labels up. */
export const TIER_HEIGHT = 58;
export const TIERS_TOP = 100;
export const DRAWING_WIDTH = 200;
export const DRAWING_HEIGHT = TIERS_TOP + TIER_HEIGHT * ORDER_STEPS.length + 16;
const BASE_Y = DRAWING_HEIGHT - 14;
const SNAP = { duration: 0.35, ease: "easeOut" } as const;

/** A metal tiffin carrier. Tiers fill from the bottom, and the lid and side
 *  clasps close on delivery. Decorative: the words are always next to it. */
export function TiffinDrawing({ status, className }: { status: OrderStatus; className?: string }) {
  const isCancelled = status === "CANCELLED";
  const current = isCancelled ? -1 : ORDER_STEPS.indexOf(status);
  const isClosed = status === "DELIVERED";

  return (
    <svg viewBox={`0 0 ${DRAWING_WIDTH} ${DRAWING_HEIGHT}`} aria-hidden="true" focusable="false" className={className}>
      <Frame />
      {ORDER_STEPS.map((step, i) => (
        <Tier key={step} y={TIERS_TOP + (ORDER_STEPS.length - 1 - i) * TIER_HEIGHT}
          isFilled={i <= current} isLive={i === current && !isClosed} isLast={step === "DELIVERED"} isEmpty={isCancelled} />
      ))}
      <Lid position={isCancelled ? "off" : isClosed ? "closed" : "open"} />
      <Clasp side="left" isClosed={isClosed} />
      <Clasp side="right" isClosed={isClosed} />
      {isCancelled && <Cross />}
    </svg>
  );
}

/** The strap that runs under the tiers and up into the carrying handle. */
function Frame() {
  const strap = `M26 ${BASE_Y}V64Q26 16 74 16H126Q174 16 174 64V${BASE_Y}`;
  return (
    <g fill="none">
      <path d={strap} className="stroke-edge" strokeWidth="10" />
      <path d={strap} className="stroke-art-shade" strokeWidth="6.5" />
      <rect x="64" y="7" width="72" height="18" rx="9" className="fill-ink" />
      <rect x="20" y={BASE_Y - 3} width="160" height="11" rx="4" className="fill-art-shade stroke-edge" strokeWidth="1.75" />
    </g>
  );
}

interface TierProps { y: number; isFilled: boolean; isLive: boolean; isLast: boolean; isEmpty: boolean }

function Tier({ y, isFilled, isLive, isLast, isEmpty }: TierProps) {
  const bowl = "M39 7V42Q39 56 54 56H146Q161 56 161 42V7Z";
  return (
    <g transform={`translate(0 ${y})`}>
      <path d={bowl} className={isEmpty ? "fill-page" : "fill-art-shade"} />
      <motion.path d={bowl} className={isLast ? "fill-veg" : "fill-mango"}
        style={{ originY: 1 }} initial={false} animate={{ scaleY: isFilled ? 1 : 0 }} transition={SNAP} />
      {!isEmpty && <Shine />}
      <path d={bowl} fill="none" className="stroke-edge" strokeWidth="1.75" strokeDasharray={isEmpty ? "6 5" : undefined} />
      <rect x="32" y="1" width="136" height="9" rx="4.5" className="fill-art-plate stroke-edge" strokeWidth="1.75" />
      {isFilled && !isLive && (
        <path d="M89 33l8 8 15-17" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className={isLast ? "stroke-card" : "stroke-on-mango"} />
      )}
      {isLive && <circle cx="100" cy="33" r="8.5" className="fill-chilli stroke-art-plate" strokeWidth="3" />}
    </g>
  );
}

/** Flat stripes instead of a gradient. A cancelled tiffin has none. */
function Shine() {
  return (
    <>
      <path d="M49 11V41Q49 49 57 51V11Z" className="fill-art-plate" opacity="0.6" />
      <path d="M62 11h4v41h-4z" className="fill-art-plate" opacity="0.6" />
      <path d="M148 11V52Q157 50 157 41V11Z" className="fill-art-line" opacity="0.12" />
    </>
  );
}

const LID = {
  open: { x: 0, y: -15, rotate: -6 },
  closed: { x: 0, y: 0, rotate: 0 },
  /** Cancelled: tipped over, clearly not about to close. */
  off: { x: 0, y: -21, rotate: -17 },
};

function Lid({ position }: { position: keyof typeof LID }) {
  return (
    <motion.g initial={false} animate={LID[position]} transition={SNAP}>
      <path d={`M42 ${TIERS_TOP - 5}Q46 ${TIERS_TOP - 27} 74 ${TIERS_TOP - 29}H126Q154 ${TIERS_TOP - 27} 158 ${TIERS_TOP - 5}Z`} className="fill-art-shade stroke-edge" strokeWidth="1.75" />
      <path d={`M55 ${TIERS_TOP - 9}Q58 ${TIERS_TOP - 23} 76 ${TIERS_TOP - 24}`} fill="none" className="stroke-art-plate" strokeWidth="4" strokeLinecap="round" opacity="0.8" />
      <rect x="32" y={TIERS_TOP - 8} width="136" height="9" rx="4.5" className="fill-art-plate stroke-edge" strokeWidth="1.75" />
    </motion.g>
  );
}

/** Swings outwards while the tiffin is open and hooks over the lid when shut. */
function Clasp({ side, isClosed }: { side: "left" | "right"; isClosed: boolean }) {
  const isLeft = side === "left";
  const x = isLeft ? 19 : 167;
  return (
    <motion.g style={{ originY: 1 }} initial={false} animate={{ rotate: isClosed ? 0 : isLeft ? -24 : 24 }} transition={SNAP}>
      <rect x={x} y={TIERS_TOP - 18} width="14" height="44" rx="5" className="fill-art-plate stroke-edge" strokeWidth="1.75" />
      <circle cx={x + 7} cy={TIERS_TOP + 18} r="2.5" className="fill-edge" />
    </motion.g>
  );
}

function Cross() {
  const cross = `M52 ${TIERS_TOP + 72}L148 ${BASE_Y - 74}M148 ${TIERS_TOP + 72}L52 ${BASE_Y - 74}`;
  return (
    <g fill="none" strokeLinecap="round">
      <path d={cross} className="stroke-card" strokeWidth="18" />
      <path d={cross} className="stroke-danger" strokeWidth="10" />
    </g>
  );
}
