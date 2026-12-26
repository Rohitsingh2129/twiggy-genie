"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { Message } from "@/state/chat-reducer";
import { LiveMark } from "./LiveMark";
import { ReplyPart, type ReplyActions } from "./ReplyPart";
import { langOf } from "./text-language";

interface ChatMessageProps extends ReplyActions {
  message: Message;
  isLatestReply: boolean;
}

export function ChatMessage({ message, isLatestReply, ...actions }: ChatMessageProps) {
  if (message.from === "user") return <UserMessage message={message} />;
  if (message.from === "update") {
    return (
      <Line speaker={<><span aria-hidden="true" className="size-2 shrink-0 bg-rani" />Update</>} className="border-y border-rule py-2">
        {message.parts.map((part, index) => <ReplyPart key={index} part={part} isCurrent={false} {...actions} />)}
      </Line>
    );
  }

  const lastIndex = message.parts.length - 1;
  return (
    <Line speaker="Genie">
      {message.state === "streaming" && lastIndex < 0 && <p className="flex items-center gap-2 text-aubergine-soft"><LiveMark />Reading your message</p>}
      {message.parts.map((part, index) => (
        <ReplyPart key={index} part={part} isCurrent={isLatestReply && index === lastIndex} {...actions} />
      ))}
      {message.state === "stopped" && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="flex items-center gap-2 text-aubergine-soft"><Icon name="stop" className="size-4" />You stopped this reply.</p>
          {isLatestReply && <Button onClick={actions.onRetry}><Icon name="retry" className="size-4" />Ask again</Button>}
        </div>
      )}
    </Line>
  );
}

/** What the user said is set like a heading, with a rule above it, so each
 *  request starts a new section of the page. */
function UserMessage({ message }: { message: Message }) {
  const text = message.parts.map((part) => (part.kind === "text" ? part.text : "")).join("");
  return (
    <Line speaker="You" className="mt-4 border-t border-edge pt-5 first:mt-0 first:border-t-0 first:pt-0">
      <p lang={langOf(text)} className="whitespace-pre-wrap text-xl font-bold leading-snug wrap-any">{text}</p>
    </Line>
  );
}

/** Speaker on the left and words on the right, like a script. Phones stack them. */
function Line({ speaker, className = "", children }: { speaker: ReactNode; className?: string; children: ReactNode }) {
  return (
    <li className={`grid gap-x-4 @2xl:grid-cols-[4.5rem_minmax(0,1fr)] ${className}`}>
      <p className="flex items-center gap-1.5 self-start text-aubergine-soft">{speaker}<span className="sr-only">:</span></p>
      <div className="grid min-w-0 gap-3">{children}</div>
    </li>
  );
}
