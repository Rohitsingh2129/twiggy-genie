"use client";

import type { SafetyCheck } from "@/lib/types";
import { useTicketChat } from "./useTicketChat";
import { WaitingButton } from "./WaitingButton";

const NOTE = "my-3 grid gap-3 border-l-4 border-rani bg-rani-wash p-3 leading-snug wrap-any";

/** Why a preview can no longer be placed, and the two ways on from there. */
export function VoidNote({ reason, isChecking, onBack }: { reason: string; isChecking: boolean; onBack: () => void }) {
  const { say, isStreaming } = useTicketChat();
  return (
    <div className={NOTE}>
      <p><strong>Void.</strong> {reason}</p>
      <WaitingButton look="main" isWaiting={isStreaming || isChecking} onPress={() => say("preview")}>Get a new preview</WaitingButton>
      <WaitingButton isWaiting={isChecking} onPress={onBack}>Back to my ticket</WaitingButton>
    </div>
  );
}

/** The server failed a safety check, so there is no way to place this order. */
export function FailedNote({ failed, onChange }: { failed: SafetyCheck[]; onChange: () => void }) {
  const { isStreaming } = useTicketChat();
  return (
    <div className={NOTE}>
      <p><strong>This order can&apos;t be placed.</strong> {failed.map((check) => check.detail).join(". ")}.</p>
      <WaitingButton look="main" isWaiting={isStreaming} onPress={onChange}>Change something</WaitingButton>
    </div>
  );
}
