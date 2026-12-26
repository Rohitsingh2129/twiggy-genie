"use client";

import type { Part } from "@/state/chat-reducer";
import { ClarifyPart } from "./ClarifyPart";
import { DishesPart } from "./DishesPart";
import { OrderPart } from "./OrderPart";
import { PreviewPart } from "./PreviewPart";
import { ProblemPart } from "./ProblemPart";
import { langOf } from "./text-language";
import { ToolTrace } from "./ToolTrace";

export interface ReplyActions {
  isStreaming: boolean;
  /** Whether a part arrived after the chat was opened here. */
  isNew: (part: Part) => boolean;
  onSend: (text: string) => void;
  onRetry: () => void;
}

interface ReplyPartProps extends ReplyActions {
  part: Part;
  /** True for the end of the latest reply, the only place with live buttons. */
  isCurrent: boolean;
}

export function ReplyPart({ part, isCurrent, isStreaming, isNew, onSend, onRetry }: ReplyPartProps) {
  switch (part.kind) {
    case "text":
      return <p lang={langOf(part.text)} className="max-w-[62ch] whitespace-pre-wrap wrap-any">{part.text}</p>;
    case "tool":
      return <ToolTrace tool={part} />;
    case "dishes":
      return <DishesPart dishes={part.dishes} />;
    case "clarify":
      return <ClarifyPart question={part.question} options={part.options} canAnswer={isCurrent} isStreaming={isStreaming} onAnswer={onSend} />;
    case "preview":
      return <PreviewPart preview={part.preview} isNew={isNew(part)} onSend={onSend} />;
    case "order":
      return <OrderPart order={part.order} placed={part.placed} isNew={isNew(part)} />;
    case "problem":
      return <ProblemPart code={part.code} message={part.message} canFix={isCurrent && !isStreaming} onRetry={onRetry} onNewPreview={() => onSend("preview my order")} />;
  }
}
