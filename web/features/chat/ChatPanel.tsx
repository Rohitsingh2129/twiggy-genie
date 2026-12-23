"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { isOn } from "@/lib/features";
import { useChat } from "@/state/chat";
import { useNotices } from "@/state/notices";
import { ChatMessage } from "./ChatMessage";
import { Composer } from "./Composer";
import { EmptyChat } from "./EmptyChat";
import { useFollowLatest } from "./use-follow-latest";
import { useSpeechOutput } from "./use-speech-output";
import { ReadAloudToggle } from "./VoiceControls";

/** The whole chat page: messages that scroll, and the composer below them. */
export function ChatPanel({ starters }: { starters: ReactNode }) {
  const { messages, isStreaming, send, stop, retry, startOver } = useChat();
  const { announce } = useNotices();
  const speech = useSpeechOutput(messages, isStreaming);
  const isEmpty = messages.length === 0;
  const { area, isAway, onScroll, jump } = useFollowLatest(messages, isStreaming, isEmpty);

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
    <div className="flex h-full flex-col">
      <div className="relative min-h-0 flex-1">
        <div ref={area} onScroll={onScroll} tabIndex={0} role="region" aria-label="Conversation" className="h-full overflow-y-auto focus-visible:-outline-offset-4">
          <div className="mx-auto max-w-3xl px-4 py-6 lg:px-8">
            {isEmpty ? <EmptyChat starters={starters} onSend={sendFromButton} /> : (
              <>
                <h1 className="sr-only">Chat with Genie</h1>
                <ol className="grid gap-4">
                  {messages.map((message) => (
                    <ChatMessage key={message.id} message={message} isLatestReply={message === latest}
                      isStreaming={isStreaming} onSend={sendFromButton} onRetry={retryFromButton} />
                  ))}
                </ol>
                {!isStreaming && <div className="mt-4 flex justify-end"><Button look="quiet" onClick={newChat} className="-mr-4">Start a new chat</Button></div>}
              </>
            )}
          </div>
        </div>
        {isAway && (
          <Button onClick={jumpFromButton} className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-md">Jump to latest</Button>
        )}
      </div>
      <Composer isStreaming={isStreaming} onSend={send} onStop={stopReply}
        tools={isOn("voice") && speech.isSupported && <ReadAloudToggle isOn={speech.isOn} onToggle={speech.toggle} />} />
    </div>
  );
}
