"use client";

import type { ReactNode } from "react";
import { GenieMark } from "@/components/brand/GenieLogo";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { Message } from "@/state/chat-reducer";
import { Bubble } from "./Bubble";
import { LiveMark } from "./LiveMark";
import { ReplyPart, type ReplyActions } from "./ReplyPart";
import { langOf } from "./text-language";
import { ToolSteps } from "./ToolSteps";

interface ChatMessageProps extends ReplyActions {
  message: Message;
  isLatestReply: boolean;
}

export function ChatMessage({ message, isLatestReply, ...actions }: ChatMessageProps) {
  if (message.from === "user") return <UserMessage message={message} />;
  if (message.from === "update") {
    return (
      <GenieMessage speaker={<p className="text-soft">Update<span className="sr-only">:</span></p>}>
        {message.parts.map((part, index) => part.kind !== "tool" && <ReplyPart key={index} part={part} isCurrent={false} {...actions} />)}
      </GenieMessage>
    );
  }

  const lastIndex = message.parts.length - 1;
  const tools = message.parts.filter((part) => part.kind === "tool");
  return (
    <GenieMessage speaker={<p className="sr-only">Genie:</p>}>
      {message.state === "streaming" && lastIndex < 0 && <Bubble className="flex items-center gap-2 text-soft"><LiveMark />Reading your message</Bubble>}
      {tools.length > 0 && <ToolSteps tools={tools} />}
      {message.parts.map((part, index) => part.kind !== "tool" && (
        <ReplyPart key={index} part={part} isCurrent={isLatestReply && index === lastIndex} {...actions} />
      ))}
      {message.state === "stopped" && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="flex items-center gap-2 text-soft"><Icon name="stop" className="size-4" />You stopped this reply.</p>
          {isLatestReply && <Button onClick={actions.onRetry}><Icon name="retry" className="size-4" />Ask again</Button>}
        </div>
      )}
    </GenieMessage>
  );
}

function UserMessage({ message }: { message: Message }) {
  const text = message.parts.map((part) => (part.kind === "text" ? part.text : "")).join("");
  return (
    <li className="mt-3 flex justify-end first:mt-0">
      <p className="sr-only">You:</p>
      <p lang={langOf(text)} className="max-w-[85%] rounded-card rounded-tr-xs bg-bubble px-4 py-2.5 whitespace-pre-wrap text-on-brand wrap-any">{text}</p>
    </li>
  );
}

/** Genie's mark stands beside the words only where there is width for it. */
function GenieMessage({ speaker, children }: { speaker: ReactNode; children: ReactNode }) {
  return (
    <li className="grid gap-x-3 @2xl:grid-cols-[2.25rem_minmax(0,1fr)]">
      <GenieMark className="hidden size-9 @2xl:block" />
      <div className="grid min-w-0 gap-3">{speaker}{children}</div>
    </li>
  );
}
