"use client";

import { useSyncExternalStore } from "react";

const neverChanges = () => () => undefined;

/** Asks the browser whether it can do something. The server answers false, so
 *  the first render matches the server's HTML. */
export function useSupported(check: () => boolean): boolean {
  return useSyncExternalStore(neverChanges, check, () => false);
}
