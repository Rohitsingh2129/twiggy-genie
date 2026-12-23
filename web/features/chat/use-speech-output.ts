"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Message } from "@/state/chat-reducer";
import { langOf } from "./text-language";
import { useSupported } from "./use-supported";

const canSpeak = () => "speechSynthesis" in window;

/** Genie's own words, without tool calls or dish lists. */
function wordsOf(message: Message): string {
  return message.parts.map((part) => {
    if (part.kind === "text") return part.text;
    if (part.kind === "clarify") return `${part.question} ${part.options.join(", ")}.`;
    return "";
  }).join(" ").trim();
}

/** Chrome cuts off long speech, so each sentence is queued on its own. */
function speak(text: string) {
  for (const sentence of text.match(/[^.!?।]+[.!?।]*/g) ?? []) {
    const utterance = new SpeechSynthesisUtterance(sentence);
    utterance.lang = langOf(sentence) === "hi" ? "hi-IN" : "en-IN";
    window.speechSynthesis.speak(utterance);
  }
}

/** Reads each reply aloud when it finishes. Off until the user turns it on. */
export function useSpeechOutput(messages: Message[], isStreaming: boolean) {
  const isSupported = useSupported(canSpeak);
  const [isOn, setOn] = useState(false);
  const wasStreaming = useRef(false);
  const isEmpty = messages.length === 0;

  useEffect(() => {
    if (!isSupported) return;
    const reply = messages.findLast((message) => message.from === "genie");
    const hasJustFinished = wasStreaming.current && !isStreaming;
    wasStreaming.current = isStreaming;
    if (isOn && hasJustFinished && reply?.state === "done") speak(wordsOf(reply));
  }, [isOn, isStreaming, isSupported, messages]);

  // Clean-up runs before the effect above speaks, so this silences the old
  // reply for a new message, a new chat, and when leaving the page.
  useEffect(() => {
    if (!isSupported) return;
    return () => window.speechSynthesis.cancel();
  }, [isEmpty, isStreaming, isSupported]);

  const toggle = useCallback(() => {
    window.speechSynthesis.cancel();
    // iPhones only allow speech later if some speech started from a tap.
    if (!isOn) window.speechSynthesis.speak(new SpeechSynthesisUtterance(""));
    setOn(!isOn);
  }, [isOn]);

  return { isSupported, isOn, toggle };
}
