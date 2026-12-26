"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { focusIfLost } from "@/lib/focus";

/** Gives the focus back to whatever had it before this opened, or to the page
 *  if that is gone. The function it returns makes it the page: for links. */
export function useReturnFocus() {
  const opener = useRef<Element>(null);
  const isLeaving = useRef(false);

  // A layout effect, so it runs before the message box takes the focus.
  useLayoutEffect(() => { opener.current ??= document.activeElement; }, []);
  useEffect(() => () => {
    if (!isLeaving.current && opener.current instanceof HTMLElement) focusIfLost(opener.current);
    focusIfLost(document.getElementById("main"));
  }, []);

  return useCallback(() => { isLeaving.current = true; }, []);
}
