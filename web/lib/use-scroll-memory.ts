"use client";

import { useEffect, useRef, type RefObject } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const GIVE_UP_MS = 4000;
const STEADY_MS = 800;
const here = () => window.location.pathname + window.location.search;

/** Browsers restore the scroll position of the window only. This does it for a
 *  scrolling element: Back and Forward return to the place the user left. */
export function useScrollMemory(area: RefObject<HTMLElement | null>) {
  const page = `${usePathname()}?${useSearchParams()}`;
  const places = useRef(new Map<string, number>());
  const shown = useRef("");
  const pending = useRef<{ url: string; top: number } | null>(null);

  useEffect(() => {
    const element = area.current;
    const onScroll = () => {
      if (!pending.current && element) places.current.set(here(), element.scrollTop);
    };
    // The address changes before the page does, so read the old place now.
    const onBack = () => {
      if (here() !== shown.current) pending.current = { url: here(), top: places.current.get(here()) ?? 0 };
    };
    element?.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("popstate", onBack);
    return () => {
      element?.removeEventListener("scroll", onScroll);
      window.removeEventListener("popstate", onBack);
    };
  }, [area]);

  useEffect(() => {
    shown.current = here();
    const target = pending.current;
    const element = area.current;
    if (!target || !element || target.url !== here()) {
      pending.current = null;
      return;
    }
    const started = performance.now();
    let frame = 0;
    const stop = () => {
      cancelAnimationFrame(frame);
      pending.current = null;
    };
    let height = 0;
    let steadySince = started;
    // Sections above may still be loading, so hold the place until the page is steady.
    const restore = () => {
      const now = performance.now();
      if (element.scrollHeight !== height) {
        height = element.scrollHeight;
        steadySince = now;
      }
      const isTallEnough = height - element.clientHeight >= target.top;
      if (isTallEnough) element.scrollTop = target.top;
      const isDone = isTallEnough && now - steadySince > STEADY_MS;
      if (isDone || now - started > GIVE_UP_MS) stop();
      else frame = requestAnimationFrame(restore);
    };
    restore();
    const gestures = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    gestures.forEach((name) => window.addEventListener(name, stop, { once: true, passive: true }));
    return () => {
      cancelAnimationFrame(frame);
      gestures.forEach((name) => window.removeEventListener(name, stop));
    };
  }, [area, page]);
}
