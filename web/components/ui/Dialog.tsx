"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

interface DialogProps {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** The browser's own dialog, which traps focus and closes on Escape for us. */
export function Dialog({ isOpen, title, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (isOpen && !dialog?.open) dialog?.showModal();
    if (!isOpen && dialog?.open) dialog.close();
  }, [isOpen]);

  return (
    <dialog ref={ref} aria-labelledby={titleId} onClose={onClose}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-sm bg-ticket p-6 text-aubergine shadow-xl backdrop:bg-aubergine/50">
      <h2 id={titleId} className="mb-3 text-xl">{title}</h2>
      {isOpen && children}
    </dialog>
  );
}
