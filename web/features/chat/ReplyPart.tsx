"use client";

import type { Part } from "@/state/chat-reducer";
import { Bubble } from "./Bubble";
import { ClarifyPart } from "./ClarifyPart";
import { DishesPart } from "./DishesPart";
import { OrderPart } from "./OrderPart";
import { PreviewPart } from "./PreviewPart";
import { ProblemPart } from "./ProblemPart";
import { SaveAllergensPart } from "./SaveAllergensPart";
import { langOf } from "./text-language";

/** What the user says to see the preview. It places nothing. */
export const ASK_FOR_PREVIEW = "preview my order";

export interface ReplyActions {
  isStreaming: boolean;
  /** Whether a part arrived after the chat was opened here. */
  isNew: (part: Part) => boolean;
  onSend: (text: string) => void;
  onRetry: () => void;
}

interface ReplyPartProps extends ReplyActions {
  part: Exclude<Part, { kind: "tool" }>;
  /** True for the end of the latest reply, the only place with live buttons. */
  isCurrent: boolean;
}

export function ReplyPart({ part, isCurrent, isStreaming, isNew, onSend, onRetry }: ReplyPartProps) {
  switch (part.kind) {
    case "text":
      return part.text.trim() ? <Bubble lang={langOf(part.text)} className="whitespace-pre-wrap">{part.text}</Bubble> : null;
    case "dishes":
      return <DishesPart dishes={part.dishes} replaces={part.replaces} isNew={isNew(part)} />;
    case "save_allergens":
      return <SaveAllergensPart allergens={part.allergens} />;
    case "clarify":
      return <ClarifyPart question={part.question} options={part.options} canAnswer={isCurrent} isStreaming={isStreaming} onAnswer={onSend} />;
    case "preview":
      return <PreviewPart preview={part.preview} isNew={isNew(part)} onSend={onSend} />;
    case "order":
      return <OrderPart order={part.order} placed={part.placed} isNew={isNew(part)} />;
    case "problem":
      return <ProblemPart code={part.code} message={part.message} canFix={isCurrent && !isStreaming} onRetry={onRetry} onNewPreview={() => onSend(ASK_FOR_PREVIEW)} />;
  }
}
