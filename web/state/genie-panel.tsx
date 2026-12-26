"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { isWideNow } from "@/lib/use-is-wide";

interface GeniePanelState {
  /** Always false on /chat, where Genie is the page. */
  isOpen: boolean;
  /** Only ever called from something the user pressed. `draft` goes into the
   *  message box for the user to finish. It is not sent. */
  open: (draft?: string) => void;
  close: () => void;
  /** Closes it when a link in it has been followed. */
  leave: () => void;
  /** Goes up each time the user asks for Genie, also on /chat, where only the focus moves. */
  asked: number;
  /** A new id each time, so the same words can be put in the box again. */
  draft: { id: number; text: string } | null;
}
const GeniePanelContext = createContext<GeniePanelState | null>(null);

export function useGeniePanel(): GeniePanelState {
  const value = useContext(GeniePanelContext);
  if (!value) throw new Error("useGeniePanel needs GeniePanelProvider");
  return value;
}

/** The sheet has its own step in the browser history, so that Back closes it. */
const SHEET = "genieSheet";
const isSheetEntry = () => Boolean(window.history.state?.[SHEET]);

export function GeniePanelProvider({ children }: { children: ReactNode }) {
  const isChatPage = usePathname() === "/chat";
  const [isOpen, setOpen] = useState(false);
  const [asked, setAsked] = useState(0);
  const [draft, setDraft] = useState<GeniePanelState["draft"]>(null);

  const open = useCallback((text?: string) => {
    if (text) setDraft((last) => ({ id: (last?.id ?? 0) + 1, text }));
    if (!isChatPage) {
      setOpen(true);
      if (!isWideNow() && !isSheetEntry()) window.history.pushState({ [SHEET]: true }, "");
    }
    setAsked((count) => count + 1);
  }, [isChatPage]);
  const leave = useCallback(() => setOpen(false), []);
  const close = useCallback(() => {
    setOpen(false);
    if (isSheetEntry()) window.history.back();
  }, []);

  useEffect(() => {
    const onBack = () => {
      setOpen(false);
      // Coming back to a page whose sheet was left through a link: skip the extra step.
      if (isSheetEntry()) window.history.back();
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);
  const value = useMemo(() => ({ isOpen: isOpen && !isChatPage, open, close, leave, asked, draft }), [isOpen, isChatPage, open, close, leave, asked, draft]);
  return <GeniePanelContext value={value}>{children}</GeniePanelContext>;
}
