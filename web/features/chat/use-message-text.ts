"use client";

import { useSyncExternalStore } from "react";
import { useGeniePanel } from "@/state/genie-panel";

export const LIMIT = 1000;

type Draft = NonNullable<ReturnType<typeof useGeniePanel>["draft"]>;
type MessageText = ReturnType<typeof createMessageText>;

/** Keyed by the provider's own `close`, so the words last as long as the
 *  conversation and never reach the next person who logs in. */
const kept = new WeakMap<object, MessageText>();

function createMessageText() {
  let text = "";
  let used: Draft | null = null;
  const listeners = new Set<() => void>();

  const write = (next: string) => {
    text = next.slice(0, LIMIT);
    listeners.forEach((listener) => listener());
  };
  /** Each draft counts once. An untouched draft is replaced by the next one,
   *  and words the user typed stay in front of it. */
  const takeDraft = (draft: Draft): boolean => {
    if (used === draft) return false;
    const isUntouched = !text.trim() || text === used?.text;
    used = draft;
    if (isUntouched) write(draft.text);
    else if (!text.includes(draft.text)) write(`${text.trimEnd()}\n${draft.text}`);
    return true;
  };
  return {
    read: () => text,
    write,
    takeDraft,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

function textFor(owner: object): MessageText {
  const found = kept.get(owner) ?? createMessageText();
  kept.set(owner, found);
  return found;
}

/** What is typed but not sent. The panel and /chat share it, and it outlives both. */
export function useMessageText() {
  const { close, draft } = useGeniePanel();
  const { read, write, takeDraft, subscribe } = textFor(close);
  const text = useSyncExternalStore(subscribe, read, () => "");
  return { text, setText: write, draft, takeDraft };
}
