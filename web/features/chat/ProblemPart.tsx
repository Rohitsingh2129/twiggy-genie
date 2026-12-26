"use client";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

interface ProblemPartProps {
  code: string;
  message: string;
  /** False once the conversation has moved on. */
  canFix: boolean;
  onRetry: () => void;
  onNewPreview: () => void;
}

/** Not an ErrorNote, because that has role="alert" and the chat state has
 *  already announced this message. */
export function ProblemPart({ code, message, canFix, onRetry, onNewPreview }: ProblemPartProps) {
  const isPreview = code.startsWith("preview_");
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-card border border-danger bg-danger-wash px-4 py-3">
      <Icon name="alert" className="size-5 text-danger" />
      <p className="min-w-40 flex-1 wrap-any">{message}</p>
      {canFix && (isPreview
        ? <Button onClick={onNewPreview}>Get a new preview</Button>
        : <Button onClick={onRetry}><Icon name="retry" className="size-4" />Send it again</Button>)}
    </div>
  );
}
