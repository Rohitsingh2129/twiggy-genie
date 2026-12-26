"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { isOn } from "@/lib/features";
import { useChat } from "@/state/chat";
import type { Message, Part } from "@/state/chat-reducer";
import { useNotices } from "@/state/notices";
import { ChatMessage } from "./ChatMessage";
import { Composer } from "./Composer";
import { EmptyChat } from "./EmptyChat";
import { useFollowLatest } from "./use-follow-latest";
import { useSpeechOutput } from "./use-speech-output";
import { ReadAloudToggle } from "./VoiceControls";

interface ChatPanelProps {
  look: "page" | "panel";
  /** True while something outside the chat is the yellow action on the screen. */
  hasMainAction: boolean;
  starters?: ReactNode;
  children?: ReactNode;
}

/** The whole chat: messages that scroll, and the composer below them. It adapts
 *  to its own width, because the panel is narrow on a wide screen. */
export function ChatPanel({ look, hasMainAction, starters, children }: ChatPanelProps) {
  const { messages, preview, isStreaming, send, stop, retry, startOver } = useChat();
  const { announce } = useNotices();
  const speech = useSpeechOutput(messages, isStreaming);
  const isEmpty = messages.length === 0;
  const isPanel = look === "panel";
  const { area, isAway, onScroll, jump } = useFollowLatest(messages, isStreaming, isEmpty);
  const [seenBefore] = useState(() => new Set(messages.flatMap((message) => message.parts)));
  const isNew = (part: Part) => !seenBefore.has(part);

  // Order updates can arrive at any time and don't answer anything.
  const latest = messages.findLast((message) => message.from !== "update");

  /** After buttons that disappear once pressed, so keyboard users keep their place. */
  const focusMessages = () => area.current?.focus({ preventScroll: true });
  const sendFromButton = (text: string) => { send(text); focusMessages(); };
  const retryFromButton = () => { retry(); focusMessages(); };
  const jumpFromButton = () => { jump(); focusMessages(); };
  const stopReply = () => { stop(); announce("Reply stopped"); };
  const newChat = () => { startOver(); announce("Started a new chat"); focusMessages(); };

  return (
    <div className="@container flex h-full flex-col">
      <div className="relative min-h-0 flex-1">
        <div ref={area} onScroll={onScroll} tabIndex={0} role="region" aria-label="Conversation" className="relative h-full overflow-y-auto focus-visible:-outline-offset-4">
          <div className="mx-auto max-w-3xl px-4 py-6 @3xl:px-8">
            {isEmpty ? <EmptyChat isPanel={isPanel} starters={starters} onSend={sendFromButton} /> : (
              <>
                {!isPanel && <h1 className="sr-only">Chat with Genie</h1>}
                <ol className="grid grid-cols-[minmax(0,1fr)] gap-4">
                  {messages.map((message) => (
                    <ChatMessage key={message.id} message={message} isLatestReply={message === latest}
                      isStreaming={isStreaming} isNew={isNew} onSend={sendFromButton} onRetry={retryFromButton} />
                  ))}
                </ol>
                {!isStreaming && <div className="mt-4 flex justify-end"><Button look="quiet" onClick={newChat} className="-mr-4">Start a new chat</Button></div>}
              </>
            )}
          </div>
        </div>
        {isAway && (
          <Button onClick={jumpFromButton} className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap shadow-md">Jump to latest</Button>
        )}
      </div>
      {children}
      <Composer isStreaming={isStreaming} hasMainAction={hasMainAction || preview !== null || hasJustPlaced(messages)} focusesOnOpen={isPanel} onSend={send} onStop={stopReply}
        tools={isOn("voice") && speech.isSupported && <ReadAloudToggle isOn={speech.isOn} onToggle={speech.toggle} />} />
    </div>
  );
}

/** An order was placed and nothing was asked since, so "Track order" comes first. */
function hasJustPlaced(messages: Message[]): boolean {
  const sinceQuestion = messages.slice(messages.findLastIndex((message) => message.from === "user") + 1);
  return sinceQuestion.some((message) => message.parts.some((part) => part.kind === "order" && part.placed));
}
