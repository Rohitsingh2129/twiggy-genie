"use client";

import { useEffect, useRef, useState } from "react";
import { focusIfLost } from "@/lib/focus";
import { askAgain, extraReasons, rupees } from "@/lib/format";
import type { Preview } from "@/lib/types";
import { WaitingButton } from "./WaitingButton";

interface ConfirmButtonsProps {
  preview: Preview;
  isWaiting: boolean;
  onPlace: () => void;
  onChange?: () => void;
}

export function ConfirmButtons({ preview, isWaiting, onPlace, onChange }: ConfirmButtonsProps) {
  const isSecondTime = preview.requires_extra_confirmation && preview.confirmations_received >= 1;
  return (
    <div className="mt-5 grid gap-3">
      {isSecondTime ? <SecondConfirmation preview={preview} isWaiting={isWaiting} onPlace={onPlace} /> : (
        <>
          <WaitingButton look="main" isWaiting={isWaiting} onPress={onPlace}>Place order</WaitingButton>
          {preview.requires_extra_confirmation && <p>This order is {extraReasons(preview)}, so we&apos;ll ask you twice.</p>}
        </>
      )}
      {onChange && <WaitingButton isWaiting={isWaiting} onPress={onChange}>Change something</WaitingButton>}
    </div>
  );
}

/** A second button in the same place as the first. It ignores presses until
 *  shortly after the reply ends, so a double click can't confirm twice. */
function SecondConfirmation({ preview, isWaiting, onPlace }: Omit<ConfirmButtonsProps, "onChange">) {
  const [isReady, setReady] = useState(false);
  const question = useRef<HTMLHeadingElement>(null);

  useEffect(() => focusIfLost(question.current), []);
  useEffect(() => {
    if (isWaiting) return;
    const timer = setTimeout(() => setReady(true), 700);
    return () => clearTimeout(timer);
  }, [isWaiting]);

  return (
    <div className="grid gap-3 border-l-4 border-turmeric bg-turmeric-wash p-3">
      <h3 ref={question} tabIndex={-1} className="text-xl outline-none">{askAgain(preview)}</h3>
      <WaitingButton look="main" isWaiting={isWaiting || !isReady} onPress={onPlace}>
        Yes, place the {rupees(preview.total)} order
      </WaitingButton>
    </div>
  );
}
