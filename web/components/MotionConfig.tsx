"use client";

import type { ReactNode } from "react";
import { MotionConfig as Config } from "motion/react";

/** Turns off movement for people who ask their device for less of it. */
export function MotionConfig({ children }: { children: ReactNode }) {
  return <Config reducedMotion="user" transition={{ duration: 0.25, ease: [0.2, 0.7, 0.2, 1] }}>{children}</Config>;
}
