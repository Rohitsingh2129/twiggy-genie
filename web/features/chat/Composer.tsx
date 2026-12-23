"use client";

import { useCallback, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { isOn } from "@/lib/features";
import { useNotices } from "@/state/notices";
import { langOf } from "./text-language";
import { useSpeechInput, type VoiceLanguage } from "./use-speech-input";
import { VoiceInput } from "./VoiceControls";

const LIMIT = 1000;
const WARN_AT = 100; // characters left

interface ComposerProps {
  isStreaming: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  /** Sits beside the microphone, e.g. "Read replies aloud". */
  tools: ReactNode;
}

export function Composer({ isStreaming, onSend, onStop, tools }: ComposerProps) {
  const id = useId();
  const { announce } = useNotices();
  const [text, setText] = useState("");
  const [language, setLanguage] = useState<VoiceLanguage>("en-IN");
  const box = useRef<HTMLTextAreaElement>(null);
  /** What was already typed when the microphone started. */
  const typed = useRef("");
  const voice = useSpeechInput(useCallback((heard: string) => setText(`${typed.current}${heard}`.slice(0, LIMIT)), []));
  const left = LIMIT - text.length;

  useLayoutEffect(() => {
    const { current } = box;
    if (!current) return;
    current.style.height = "auto";
    current.style.height = `${current.scrollHeight + 2}px`; // 2px of border
  }, [text]);

  const submit = () => {
    if (isStreaming) return;
    if (!text.trim()) return box.current?.focus();
    voice.cancel();
    onSend(text);
    setText("");
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // Hindi keyboards use Enter to accept a word. Safari reports that as key code 229.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    submit();
  };
  const listen = () => {
    typed.current = text.trim() ? `${text.trimEnd()} ` : "";
    voice.start(language);
    announce(`Listening in ${language === "hi-IN" ? "Hindi" : "English"}`);
  };

  return (
    <div className="shrink-0 border-t border-edge bg-ticket">
      <div className="mx-auto max-w-3xl px-4 py-3 lg:px-8">
        {/* Phones need the height for the conversation. */}
        <label htmlFor={id} className="mb-1.5 block font-semibold max-sm:sr-only">Message Genie</label>
        <textarea ref={box} id={id} rows={1} maxLength={LIMIT} value={text} lang={langOf(text)} enterKeyHint="send"
          placeholder="Something spicy under 300" aria-describedby={`${id}-note`} onKeyDown={onKeyDown}
          onChange={(event) => { voice.cancel(); setText(event.target.value); }}
          className="block max-h-36 min-h-11 w-full resize-none rounded-sm border border-edge px-3 py-2 placeholder:text-aubergine-soft wrap-any" />
        <p id={`${id}-note`} className="text-aubergine-soft">
          {left <= WARN_AT && `${left} of ${LIMIT} characters left`}
        </p>
        {voice.problem && <p role="status" className="mt-1 text-rani-ink">{voice.problem}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {isOn("voice") && voice.isSupported && (
            <VoiceInput isListening={voice.isListening} language={language} onLanguage={setLanguage} onStart={listen} onFinish={voice.finish} />
          )}
          {tools}
          {/* One button for both jobs, so keyboard focus stays on it. */}
          <Button look={isStreaming ? "plain" : "main"} onClick={isStreaming ? onStop : submit} className="ml-auto min-w-24">
            <Icon name={isStreaming ? "stop" : "send"} />{isStreaming ? "Stop" : "Send"}
          </Button>
        </div>
      </div>
    </div>
  );
}
