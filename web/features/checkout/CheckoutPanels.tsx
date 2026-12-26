"use client";

import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/States";
import { TicketPaper } from "@/components/ui/TicketPaper";
import { WaitingButton } from "@/features/preview/WaitingButton";

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <TicketPaper className="text-lg leading-6">
      <h2 tabIndex={-1} className="border-b-2 border-aubergine pb-2 text-2xl outline-none">{title}</h2>
      <div className="mt-4 grid gap-4">{children}</div>
    </TicketPaper>
  );
}

export function UpdatingPanel() {
  return <Panel title="Check your order"><Skeleton lines={8} label="Getting the total and the safety checks" /></Panel>;
}

/** The dishes came from somewhere else while this page was open. */
export function AskPanel({ isWaiting, onAsk }: { isWaiting: boolean; onAsk: () => void }) {
  return (
    <Panel title="Ready to check your order?">
      <p>Get the total and the safety checks. Nothing is ordered yet.</p>
      <WaitingButton look="main" isWaiting={isWaiting} onPress={onAsk}>Check my order</WaitingButton>
    </Panel>
  );
}

interface FailurePanelProps {
  failure: { code: string; message: string };
  isWaiting: boolean;
  onRetry: () => void;
  onChangeDishes: () => void;
}

export function FailurePanel({ failure: { code, message }, isWaiting, onRetry, onChangeDishes }: FailurePanelProps) {
  const reason = <p className="border-l-4 border-rani bg-rani-wash p-3 wrap-any">{message}</p>;
  const retry = <WaitingButton isWaiting={isWaiting} onPress={onRetry}>Try again</WaitingButton>;

  switch (code) {
    case "address_missing":
      return <Panel title="Where should it go?">{reason}<ButtonLink href="/profile?next=/checkout" look="main" className="w-full">Add your address</ButtonLink></Panel>;
    case "restaurant_closed":
    case "outside_city":
      return <Panel title="This restaurant can't deliver now">{reason}<ButtonLink href="/home" look="main" className="w-full">Browse food</ButtonLink>{retry}</Panel>;
    case "conflict":
      return <Panel title="A dish has to change">{reason}<WaitingButton look="main" isWaiting={isWaiting} onPress={onChangeDishes}>Change your dishes</WaitingButton>{retry}</Panel>;
    default:
      return <Panel title="We couldn't check your order">{reason}<WaitingButton look="main" isWaiting={isWaiting} onPress={onRetry}>Try again</WaitingButton></Panel>;
  }
}
