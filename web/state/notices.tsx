"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";

interface Notices {
  /** Read out by screen readers only. */
  announce: (text: string) => void;
  /** Shown briefly at the top of the screen and read out. */
  notify: (text: string) => void;
}
const NoticeContext = createContext<Notices | null>(null);

export function useNotices(): Notices {
  const value = useContext(NoticeContext);
  if (!value) throw new Error("useNotices needs NoticeProvider");
  return value;
}

export function NoticeProvider({ children }: { children: ReactNode }) {
  const [spoken, setSpoken] = useState({ id: 0, text: "" });
  const [shown, setShown] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const announce = useCallback((text: string) => setSpoken((last) => ({ id: last.id + 1, text })), []);
  const notify = useCallback((text: string) => {
    announce(text);
    setShown(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setShown(null), 5000);
  }, [announce]);
  const value = useMemo(() => ({ announce, notify }), [announce, notify]);

  return (
    <NoticeContext value={value}>
      {children}
      {/* The key makes a repeated message count as new, so it is read again. */}
      <div role="status" aria-live="polite" className="sr-only"><p key={spoken.id}>{spoken.text}</p></div>
      <div aria-hidden className="pointer-events-none fixed inset-x-4 top-16 z-50 flex justify-center">
        <AnimatePresence>
          {shown && (
            <motion.p
              initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="max-w-md rounded-sm bg-aubergine px-4 py-2.5 text-white shadow-lg wrap-any"
            >
              {shown}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </NoticeContext>
  );
}
