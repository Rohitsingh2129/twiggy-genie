"use client";

import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api";
import { focusMain } from "@/lib/focus-main";
import { useLoad } from "@/lib/use-load";
import { useChat } from "@/state/chat";

/** Ideas from the server. An extra, so it stays silent if it fails. */
export function Suggestions() {
  const { data: suggestions } = useLoad("suggestions", api.getSuggestions);
  const { send, isStreaming } = useChat();
  if (!suggestions?.length) return null;

  return (
    <section aria-labelledby="suggestions-title">
      <h2 id="suggestions-title" className="text-xl">Ideas for now</h2>
      <ul className="mt-3 overflow-hidden rounded-card border border-rule bg-card">
        {suggestions.map(({ id, title, reason, message }) => (
          <li key={id} className="border-b border-rule last:border-b-0">
            <button type="button" disabled={isStreaming} onClick={() => { send(message); focusMain(); }} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-tint disabled:opacity-55">
              <span className="min-w-0 flex-1 wrap-any">
                <span className="block font-semibold leading-snug">{title}</span>
                <span className="block text-soft">{reason}</span>
              </span>
              <Icon name="send" className="size-5" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
