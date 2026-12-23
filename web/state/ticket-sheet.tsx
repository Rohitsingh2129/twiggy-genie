"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

/** On phones the ticket is a bottom sheet. This says whether it is open. */
interface TicketSheet {
  isOpen: boolean;
  setOpen: (isOpen: boolean) => void;
}
const TicketSheetContext = createContext<TicketSheet | null>(null);

export function useTicketSheet(): TicketSheet {
  const value = useContext(TicketSheetContext);
  if (!value) throw new Error("useTicketSheet needs TicketSheetProvider");
  return value;
}

export function TicketSheetProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const value = useMemo(() => ({ isOpen, setOpen }), [isOpen]);
  return <TicketSheetContext value={value}>{children}</TicketSheetContext>;
}
