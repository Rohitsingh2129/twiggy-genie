import type { Message } from "@/state/chat-reducer";

/** An order was placed and nothing was asked since. */
export function hasJustPlaced(messages: Message[]): boolean {
  const sinceQuestion = messages.slice(messages.findLastIndex((message) => message.from === "user") + 1);
  return sinceQuestion.some((message) => message.parts.some((part) => part.kind === "order" && part.placed));
}
