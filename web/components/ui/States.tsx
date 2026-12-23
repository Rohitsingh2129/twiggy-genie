import type { ReactNode } from "react";
import { Button } from "./Button";
import { Icon } from "./Icon";

/** Grey lines shown while something loads. */
export function Skeleton({ lines = 3, label }: { lines?: number; label: string }) {
  return (
    <div role="status" className="grid gap-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} aria-hidden="true" className="h-5 animate-[shimmer_1.4s_ease-in-out_infinite] rounded-sm bg-steel-deep" style={{ width: `${92 - ((i * 23) % 45)}%` }} />
      ))}
    </div>
  );
}

/** Use heading="h1" when this is all there is on the page. */
export function EmptyState({ title, heading: Heading = "h2", children }: { title: string; heading?: "h1" | "h2"; children?: ReactNode }) {
  return (
    <div className="grid justify-items-start gap-3 py-8">
      <Heading className="text-xl">{title}</Heading>
      {children}
    </div>
  );
}

export function ErrorNote({ message, onRetry, retryLabel = "Try again" }: { message: string; onRetry?: () => void; retryLabel?: string }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 border-l-4 border-rani bg-rani-wash px-4 py-3">
      <Icon name="alert" className="size-5 text-rani-ink" />
      <p className="min-w-40 flex-1 wrap-any">{message}</p>
      {onRetry && <Button onClick={onRetry}>{retryLabel}</Button>}
    </div>
  );
}
