"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";

interface WaitingButtonProps {
  look?: "main" | "plain";
  isWaiting: boolean;
  /** Id of the text that says why the button is waiting. */
  reasonId?: string;
  onPress: () => void;
  children: ReactNode;
}

/** aria-disabled, not disabled: a disabled button drops keyboard focus, and
 *  here the wait is only a second or two. */
export function WaitingButton({ look = "plain", isWaiting, reasonId, onPress, children }: WaitingButtonProps) {
  return (
    <Button look={look} aria-disabled={isWaiting} aria-describedby={reasonId}
      onClick={() => { if (!isWaiting) onPress(); }}
      className={`w-full text-lg ${isWaiting ? "cursor-not-allowed opacity-55" : ""}`}>
      {children}
    </Button>
  );
}
