"use client";

import { Icon } from "@/components/ui/Icon";
import type { VoiceLanguage } from "./use-speech-input";

const TOGGLE = "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-sm border px-2.5";
const OFF = "border-edge bg-ticket hover:border-aubergine";
const ON = "border-aubergine bg-aubergine text-white";

interface VoiceInputProps {
  isListening: boolean;
  language: VoiceLanguage;
  onLanguage: (language: VoiceLanguage) => void;
  onStart: () => void;
  onFinish: () => void;
}

export function VoiceInput({ isListening, language, onLanguage, onStart, onFinish }: VoiceInputProps) {
  return (
    <>
      <button type="button" onClick={isListening ? onFinish : onStart} title={isListening ? "Stop listening" : "Speak"} className={`${TOGGLE} ${isListening ? ON : OFF}`}>
        <Icon name={isListening ? "stop" : "mic"} />
        <span className="@max-lg:sr-only">{isListening ? "Stop listening" : "Speak"}</span>
      </button>
      <select aria-label="Language you speak" value={language} disabled={isListening} onChange={(event) => onLanguage(event.target.value as VoiceLanguage)}
        className="min-h-11 rounded-sm border border-edge bg-ticket px-2 disabled:opacity-55">
        <option value="en-IN">English</option>
        <option value="hi-IN" lang="hi">हिन्दी</option>
      </select>
    </>
  );
}

export function ReadAloudToggle({ isOn, onToggle }: { isOn: boolean; onToggle: () => void }) {
  return (
    <button type="button" aria-pressed={isOn} onClick={onToggle} title="Read replies aloud" className={`${TOGGLE} ${isOn ? ON : OFF}`}>
      <Icon name="speaker" />
      <span className="@max-lg:sr-only">Read replies aloud</span>
      {isOn && <Icon name="check" className="size-4" />}
    </button>
  );
}
