"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DishGroup } from "./menu-groups";

const USER_SCROLLS = ["wheel", "touchmove", "keydown", "pointerdown"] as const;
const READING_LINE = 0.15; // of the visible height

/** Which group is being read, and a way to jump to another one. */
export function useCurrentGroup(groups: DishGroup[]) {
  const [seen, setSeen] = useState<string | null>(null);
  // The last groups can be too short to reach the top of the page. After a jump
  // the chosen group stays current until the user scrolls again.
  const isHeld = useRef(false);
  const ids = groups.map((group) => group.id).join(" ");

  useEffect(() => {
    const main = document.getElementById("main");
    if (!main || !ids) return;
    const order = ids.split(" ");

    const read = () => {
      if (isHeld.current) return;
      const isAtEnd = main.scrollTop + main.clientHeight >= main.scrollHeight - 2;
      const line = main.getBoundingClientRect().top + main.clientHeight * READING_LINE;
      const hasStarted = (id: string) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= line;
      setSeen((isAtEnd ? order.at(-1) : order.findLast(hasStarted)) ?? null);
    };
    const release = () => { isHeld.current = false; };

    main.addEventListener("scroll", read, { passive: true });
    for (const type of USER_SCROLLS) main.addEventListener(type, release, { passive: true });
    return () => {
      main.removeEventListener("scroll", read);
      for (const type of USER_SCROLLS) main.removeEventListener(type, release);
    };
  }, [ids]);

  const jumpTo = useCallback((id: string) => {
    const section = document.getElementById(id);
    if (!section) return;
    isHeld.current = true;
    setSeen(id);
    section.querySelector("h2")?.focus({ preventScroll: true });
    const isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    section.scrollIntoView({ behavior: isCalm ? "auto" : "smooth", block: "start" });
  }, []);

  const current = groups.find((group) => group.id === seen)?.id ?? groups[0]?.id;
  return { current, jumpTo };
}
