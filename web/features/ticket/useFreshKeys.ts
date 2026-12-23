"use client";

import { useState } from "react";

/** Which keys are new since the list last changed, so that several dishes
 *  arriving together print one after another. */
export function useFreshKeys(keys: string[]): string[] {
  const [last, setLast] = useState({ keys, fresh: keys });
  if (last.keys.join() !== keys.join()) {
    const next = { keys, fresh: keys.filter((key) => !last.keys.includes(key)) };
    setLast(next);
    return next.fresh;
  }
  return last.fresh;
}
