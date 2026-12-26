"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { isOn } from "@/lib/features";
import { useGeniePanel } from "@/state/genie-panel";
import { useNotices } from "@/state/notices";
import { langOf } from "./text-language";
import { LIMIT, useMessageText } from "./use-message-text";
import { useSpeechInput, type VoiceLanguage } from "./use-speech-input";
import { VoiceInput } from "./VoiceControls";

const WARN_AT = 100; // characters left

interface ComposerProps {
  isStreaming: boolean;
  /** Something else is the yellow action, so Send is plain. */
  hasMainAction: boolean;
  focusesOnOpen: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  tools: ReactNode;
}

export function Composer({ isStreaming, hasMainAction, focusesOnOpen, onSend, onStop, tools }: ComposerProps) {
  const id = useId();
  const { announce } = useNotices();
  const { text, setText, draft, takeDraft } = useMessageText();
  const [language, setLanguage] = useState<VoiceLanguage>("en-IN");
  const box = useRef<HTMLTextAreaElement>(null);
  const { asked } = useGeniePanel();
  const askedBefore = useRef(asked);
  /** What was already typed when the microphone started. */
  const typed = useRef("");
  const voice = useSpeechInput(useCallback((heard: string) => setText(`${typed.current}${heard}`), [setText]));
  const { cancel } = voice;
  const left = LIMIT - text.length;

  useLayoutEffect(() => {
    const { current } = box;
    if (!current) return;
    current.style.height = "auto";
    current.style.height = `${current.scrollHeight + 2}px`; // 2px of border
  }, [text]);

  useEffect(() => {
    if (!focusesOnOpen && asked === askedBefore.current) return;
    box.current?.focus();
    box.current?.setSelectionRange(LIMIT, LIMIT);
  }, [asked, focusesOnOpen]);
  useEffect(() => {
    if (!draft || !box.current || !takeDraft(draft)) return;
    cancel();
    box.current.focus();
    // Moves to the end by itself when the words change, but not when they don't.
    box.current.setSelectionRange(LIMIT, LIMIT);
  }, [draft, takeDraft, cancel]);

  const submit = () => {
    if (isStreaming) return;
    if (!text.trim()) return box.current?.focus();
    cancel();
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
      <div className="mx-auto max-w-3xl px-4 py-3 @3xl:px-8">
        {/* Narrow places need the height for the conversation. */}
        <label htmlFor={id} className="mb-1.5 block font-semibold @max-2xl:sr-only">Message Genie</label>
        <textarea ref={box} id={id} rows={1} maxLength={LIMIT} value={text} lang={langOf(text)} enterKeyHint="send"
          placeholder="Something spicy under 300" aria-describedby={`${id}-note`} onKeyDown={onKeyDown}
          onChange={(event) => { cancel(); setText(event.target.value); }}
          className="block max-h-36 min-h-11 w-full resize-none rounded-sm border border-edge px-3 py-2 placeholder:text-aubergine-soft wrap-any" />
        <p id={`${id}-note`} className="text-aubergine-soft">
          {left <= WARN_AT && `${left} of ${LIMIT} characters left`}
        </p>
        {voice.problem && <p role="status" className="mt-1 text-rani-ink">{voice.problem}</p>}
        <div className="mt-2 flex items-center gap-2">
          {isOn("voice") && voice.isSupported && (
            <VoiceInput isListening={voice.isListening} language={language} onLanguage={setLanguage} onStart={listen} onFinish={voice.finish} />
          )}
          {tools}
          {/* One button for both jobs, so keyboard focus stays on it. */}
          <Button look={isStreaming || hasMainAction ? "plain" : "main"} onClick={isStreaming ? onStop : submit} className="ml-auto min-w-24">
            <Icon name={isStreaming ? "stop" : "send"} />{isStreaming ? "Stop" : "Send"}
          </Button>
        </div>
      </div>
    </div>
  );
}
