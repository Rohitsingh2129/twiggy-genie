"use client";

import { Button } from "@/components/ui/Button";
import { Bubble } from "./Bubble";
import { langOf } from "./text-language";

interface ClarifyPartProps {
  question: string;
  options: string[];
  /** Only the latest question can still be answered by tapping. */
  canAnswer: boolean;
  isStreaming: boolean;
  onAnswer: (answer: string) => void;
}

export function ClarifyPart({ question, options, canAnswer, isStreaming, onAnswer }: ClarifyPartProps) {
  return (
    <div className="grid gap-3">
      <Bubble lang={langOf(question)} className="font-semibold">{question}</Bubble>
      {canAnswer && options.length > 0 && (
        <>
          <ul className="flex flex-wrap gap-2">
            {options.map((option) => (
              <li key={option}>
                <Button lang={langOf(option)} disabled={isStreaming} onClick={() => onAnswer(option)} className="wrap-any">{option}</Button>
              </li>
            ))}
          </ul>
          <p className="text-soft">Or type your own answer below.</p>
        </>
      )}
      {!canAnswer && options.length > 0 && <p className="text-soft wrap-any">Choices were {options.join(", ")}.</p>}
    </div>
  );
}
