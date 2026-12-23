"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, messageOf, RequestError } from "@/lib/api";
import type { GroupOrder } from "@/lib/types";
import { useLoad } from "@/lib/use-load";
import { useNotices } from "@/state/notices";

const POLL_MS = 4_000;

/** The group as a friend sees it. `null` means the link leads nowhere. */
export function useGuestGroup(code: string) {
  const { announce, notify } = useNotices();
  const [isBusy, setBusy] = useState(false);
  /** Counts requests, so a slow older answer can't undo a newer one. */
  const latest = useRef(0);

  const { data: group, error, reload, setData } = useLoad<GroupOrder | null>(`group-${code}`, () =>
    api.getGroup(code).catch((problem: unknown) => {
      if (problem instanceof RequestError && problem.status === 404) return null;
      throw problem;
    }));

  const refresh = useCallback(async () => {
    const request = ++latest.current;
    const next = await api.getGroup(code).catch(() => null);
    if (next && request === latest.current) setData(next);
  }, [code, setData]);

  const isOpen = group?.status === "open";
  useEffect(() => {
    if (!isOpen) return;
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, POLL_MS);
    return () => clearInterval(timer);
  }, [isOpen, refresh]);

  /** Runs one change and says what happened. Answers whether it worked. */
  const change = async (request: () => Promise<GroupOrder>, done: string): Promise<boolean> => {
    // Ignored here instead of disabling the buttons, which would drop the focus.
    if (isBusy) return false;
    setBusy(true);
    try {
      const next = await request();
      latest.current++;
      setData(next);
      announce(done);
      return true;
    } catch (problem) {
      notify(messageOf(problem));
      // For example when the host has just closed the group.
      void refresh();
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { group, error, reload, isBusy, change };
}
