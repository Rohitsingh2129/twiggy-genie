"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { isOn } from "@/lib/features";
import { useCart } from "@/state/cart";
import { useChat } from "@/state/chat";
import type { Part } from "@/state/chat-reducer";
import { useNotices } from "@/state/notices";
import { CartActions } from "./CartActions";
import { ChatMessage } from "./ChatMessage";
import { Composer } from "./Composer";
import { EmptyChat } from "./EmptyChat";
import { OrderActions } from "./OrderActions";
import { ASK_FOR_PREVIEW } from "./ReplyPart";
import { useFollowLatest } from "./use-follow-latest";
import { useIsVoid } from "./use-is-void";
import { useOrderToTrack } from "./use-order-to-track";
import { useSpeechOutput } from "./use-speech-output";
import { ReadAloudToggle } from "./VoiceControls";

interface ChatPanelProps {
  look: "page" | "panel";
  /** True while something outside the chat is the yellow action on the screen. */
  hasMainAction: boolean;
  showsCart?: boolean;
  starters?: ReactNode;
}

/** The whole chat: messages that scroll, and the composer below them. It adapts
 *  to its own width, because the panel is narrow on a wide screen. */
export function ChatPanel({ look, hasMainAction, showsCart = true, starters }: ChatPanelProps) {
  const { messages, preview, previewProblem, isStreaming, send, stop, retry, startOver } = useChat();
  const { cart } = useCart();
  const { announce } = useNotices();
  const speech = useSpeechOutput(messages, isStreaming);
  const isEmpty = messages.length === 0;
  const isPanel = look === "panel";
  const { area, isAway, onScroll, jump } = useFollowLatest(messages, isStreaming, isEmpty);
  const [seenBefore] = useState(() => new Set(messages.flatMap((message) => message.parts)));
  const isNew = (part: Part) => !seenBefore.has(part);

  // Order updates can arrive at any time and don't answer anything.
  const latest = messages.findLast((message) => message.from !== "update");

  const isVoid = useIsVoid(preview);
  const orderToTrack = useOrderToTrack();
  const cartToOrder = showsCart && !orderToTrack && cart?.items.length ? cart : null;
  // The slip has the yellow button, except when it points to a newer preview at checkout.
  const isTaken = hasMainAction || (preview !== null && previewProblem !== "replaced");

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
            {isEmpty ? <EmptyChat starters={starters} onSend={sendFromButton} /> : (
              <>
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
      </div>
      <div className="shrink-0 border-t border-rule bg-card">
        {isAway && <div className="flex justify-center"><Button look="quiet" onClick={jumpFromButton} className="-mb-3">Jump to latest</Button></div>}
        {cartToOrder && (
          <CartActions cart={cartToOrder} canOrderHere={preview === null || isVoid} isWaiting={isStreaming || previewProblem === "checking"}
            hasMainAction={isTaken} onOrderHere={() => sendFromButton(ASK_FOR_PREVIEW)} />
        )}
        {orderToTrack && <OrderActions order={orderToTrack} hasMainAction={isTaken} />}
        <Composer isStreaming={isStreaming} hasMainAction={isTaken || cartToOrder !== null || orderToTrack !== null} focusesOnOpen={isPanel} onSend={send} onStop={stopReply}
          tools={isOn("voice") && speech.isSupported && <ReadAloudToggle isOn={speech.isOn} onToggle={speech.toggle} />} />
      </div>
    </div>
  );
}
