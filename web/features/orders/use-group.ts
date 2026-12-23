"use client";

import { useCallback, useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import type { GroupOrder } from "@/lib/types";
import { useCart } from "@/state/cart";
import { useNotices } from "@/state/notices";

const POLL_MS = 4_000;

/* The ticket is on the page more than once (desktop panel, phone sheet), so the
 * open group and its timer live here, outside React. The first component that
 * needs the group starts the timer and the last one to leave stops it. */
let group: GroupOrder | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

type OnChange = (next: GroupOrder, before: GroupOrder | null) => void;

async function check(code: string, onChange: OnChange) {
  if (document.hidden) return;
  // A failed check is skipped, because another one follows in 4 seconds.
  const next = await api.getGroup(code).catch(() => null);
  if (!next || !listeners.size || JSON.stringify(next) === JSON.stringify(group)) return;
  const before = group?.code === code ? group : null;
  group = next;
  onChange(next, before);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void, code: string, onChange: OnChange) {
  listeners.add(listener);
  if (listeners.size === 1) {
    void check(code, onChange);
    timer = setInterval(() => void check(code, onChange), POLL_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    clearInterval(timer);
    group = null;
  };
}

/** The host's open group. Friends' dishes reach the ticket through here. */
export function useGroup(code: string): GroupOrder | null {
  const { reload } = useCart();
  const { announce } = useNotices();

  const onChange = useCallback<OnChange>((next, before) => {
    void reload();
    const newcomers = before ? next.members.slice(before.members.length) : [];
    if (newcomers.length) announce(`${newcomers.map((member) => member.name).join(" and ")} joined your group order.`);
    else if (before && friendDishes(next) !== friendDishes(before)) announce("A friend changed their dishes on your ticket.");
  }, [announce, reload]);

  const watch = useCallback((listener: () => void) => subscribe(listener, code, onChange), [code, onChange]);
  return useSyncExternalStore(watch, () => group, () => null);
}

function friendDishes({ items, members }: GroupOrder): string {
  const hostId = members.find((member) => member.is_host)?.id;
  return items.filter((item) => item.person?.id !== hostId).map((item) => `${item.person?.id} ${item.dish_id} ${item.quantity}`).join();
}
