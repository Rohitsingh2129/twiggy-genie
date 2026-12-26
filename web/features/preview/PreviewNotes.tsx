"use client";

import { ButtonLink } from "@/components/ui/Button";
import type { PreviewProblem, SafetyCheck } from "@/lib/types";
import { WaitingButton } from "./WaitingButton";

const NOTE = "my-3 grid gap-3 border-l-4 border-chilli bg-danger-wash p-3 leading-snug wrap-any";

interface VoidNoteProps {
  reason: string;
  problem: PreviewProblem | null;
  isNewerInView: boolean;
  isWaiting: boolean;
  onRenew: () => void;
}

/** Why a preview can no longer be placed, and the way on from there. A new
 *  preview is not the first choice when a newer one is in view, or when the order
 *  may have been placed. */
export function VoidNote({ reason, problem, isNewerInView, isWaiting, onRenew }: VoidNoteProps) {
  const hasBetterChoice = problem === "unknown" || (problem === "replaced" && isNewerInView);
  return (
    <div className={NOTE}>
      <p><strong>Void.</strong> {reason}</p>
      {problem === "unknown" && <ButtonLink href="/orders" look="main" className="w-full text-lg">Look in your orders</ButtonLink>}
      <WaitingButton look={hasBetterChoice ? "plain" : "main"} isWaiting={isWaiting} onPress={onRenew}>Get a new preview</WaitingButton>
    </div>
  );
}

export function FailedNote({ failed, isWaiting, onChange }: { failed: SafetyCheck[]; isWaiting: boolean; onChange?: () => void }) {
  return (
    <div className={NOTE}>
      <p><strong>This order can&apos;t be placed.</strong> {failed.map((check) => check.detail).join(". ")}.</p>
      {onChange && <WaitingButton look="main" isWaiting={isWaiting} onPress={onChange}>Change something</WaitingButton>}
    </div>
  );
}
