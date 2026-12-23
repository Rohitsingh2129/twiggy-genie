"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSupported } from "./use-supported";

export type VoiceLanguage = "en-IN" | "hi-IN";

/** TypeScript has the event types but not the recogniser itself. */
interface Recognizer {
  lang: string;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  /** Finishes the last words. */
  stop: () => void;
  /** Throws the last words away. */
  abort: () => void;
}
type RecognizerClass = new () => Recognizer;

function recognizerClass(): RecognizerClass | undefined {
  const scope = window as { SpeechRecognition?: RecognizerClass; webkitSpeechRecognition?: RecognizerClass };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}
const canListen = () => recognizerClass() !== undefined;

const BLOCKED = "The microphone is blocked. Allow it in your browser settings, then try again.";
const PROBLEMS: Record<string, string> = {
  "not-allowed": BLOCKED,
  "service-not-allowed": BLOCKED,
  "no-speech": "I didn't hear anything. Press the microphone and try again.",
  "audio-capture": "I couldn't find a microphone. Type your message instead.",
  "network": "Voice typing couldn't connect. Check your connection, or type your message.",
  "language-not-supported": "Your browser can't listen in this language. Try the other one, or type your message.",
};

/** Turns speech into text. `onTranscript` gets everything heard so far, each time it changes. */
export function useSpeechInput(onTranscript: (text: string) => void) {
  const isSupported = useSupported(canListen);
  const [isListening, setListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const current = useRef<Recognizer>(null);

  /** Drops the recogniser, so words that arrive late can't change the text. */
  const cancel = useCallback(() => {
    const recognizer = current.current;
    current.current = null;
    recognizer?.abort();
    setListening(false);
    setProblem(null);
  }, []);
  const finish = useCallback(() => current.current?.stop(), []);
  useEffect(() => () => { current.current?.abort(); current.current = null; }, []);

  const start = useCallback((language: VoiceLanguage) => {
    const Recognizer = recognizerClass();
    if (!Recognizer || current.current) return;
    const recognizer = new Recognizer();
    current.current = recognizer;
    recognizer.lang = language;
    recognizer.interimResults = true;
    recognizer.onresult = (event) => {
      if (current.current !== recognizer) return;
      onTranscript(Array.from(event.results, (result) => result[0]?.transcript ?? "").join(""));
    };
    recognizer.onerror = (event) => {
      if (current.current === recognizer) setProblem(PROBLEMS[event.error] ?? "Voice typing stopped working. Type your message instead.");
    };
    recognizer.onend = () => {
      if (current.current !== recognizer) return;
      current.current = null;
      setListening(false);
    };
    setProblem(null);
    setListening(true);
    recognizer.start();
  }, [onTranscript]);

  return { isSupported, isListening, problem, start, finish, cancel };
}
