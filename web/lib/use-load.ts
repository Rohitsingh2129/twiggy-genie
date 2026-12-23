"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { messageOf } from "./api";

interface Loaded<T> {
  key: string;
  attempt: number;
  data?: T;
  error?: string;
}

/** Loads data when `key` changes. Old data stays visible while new data loads,
 *  and also when a reload fails. */
export function useLoad<T>(key: string, load: () => Promise<T>) {
  const [state, setState] = useState<Loaded<T> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const loader = useRef(load);
  useEffect(() => { loader.current = load; });

  useEffect(() => {
    let isCurrent = true;
    loader.current().then(
      (data) => isCurrent && setState({ key, attempt, data }),
      (error) => isCurrent && setState((old) => ({
        key, attempt, error: messageOf(error), data: old?.key === key ? old.data : undefined,
      })),
    );
    return () => { isCurrent = false; };
  }, [key, attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  const setData = useCallback((data: T) => setState((old) => ({ key, attempt: old?.attempt ?? 0, data })), [key]);

  const isLoading = state?.key !== key || state.attempt !== attempt;
  // With nothing else to show, a retry goes back to the loading state.
  const hidesError = state?.key !== key || (isLoading && state.data === undefined);
  return { data: state?.data, error: hidesError ? undefined : state?.error, isLoading, reload, setData };
}
