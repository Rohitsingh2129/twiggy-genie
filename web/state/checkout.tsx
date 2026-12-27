"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { api, RequestError, messageOf } from "@/lib/api";
import { findOutcome } from "@/lib/find-outcome";
import type { Order, Preview, PreviewProblem } from "@/lib/types";
import { useCart } from "./cart";
import { useChat } from "./chat";
import { useNotices } from "./notices";

interface Failure { code: string; message: string }

interface CheckoutState {
  preview: Preview | null;
  /** Why it can't be used any more. A changed cart and the clock are not here:
   *  usePreviewStatus() adds those. */
  problem: PreviewProblem | null;
  /** Why the last preview couldn't be made, for example no address. */
  failure: Failure | null;
  isBusy: boolean;
  /** Stays true until the cart is known to be empty, also when the user leaves the page. */
  isPlacing: boolean;
  makePreview: () => Promise<void>;
  /** The order once it is placed. Null when it wasn't, with the reason above. */
  place: () => Promise<Order | null>;
}
const CheckoutContext = createContext<CheckoutState | null>(null);

export function useCheckout(): CheckoutState {
  const value = useContext(CheckoutContext);
  if (!value) throw new Error("useCheckout needs CheckoutProvider");
  return value;
}

interface Made {
  preview: Preview;
  problem: PreviewProblem | null;
  /** Genie's latest preview at that moment. A different one now is newer. */
  genieId: string | null;
}

/** Restates the expiry in this device's own time, in case its clock is wrong. */
export const onLocalClock = (preview: Preview): Preview =>
  ({ ...preview, expires_at: new Date(Date.now() + preview.expires_in_seconds * 1000).toISOString() });

export function CheckoutProvider({ children }: { children: ReactNode }) {
  const { lastPreviewId, outdatePreview, outdateOrder } = useChat();
  const { reload } = useCart();
  const { announce } = useNotices();
  const [made, setMade] = useState<Made | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [isPlacing, setPlacing] = useState(false);
  const isRunning = useRef(false); // Stops a double click before the button can.

  /** One request at a time, or null when another is still running. */
  const runAlone = useCallback(async <T,>(work: () => Promise<T>): Promise<T | null> => {
    if (isRunning.current) return null;
    isRunning.current = true;
    setBusy(true);
    try {
      return await work();
    } finally {
      isRunning.current = false;
      setBusy(false);
    }
  }, []);

  const makePreview = useCallback(async () => {
    await runAlone(async () => {
      try {
        const preview = onLocalClock(await api.previewCheckout());
        setMade({ preview, problem: null, genieId: lastPreviewId });
        setFailure(null);
        outdatePreview();
      } catch (error) {
        setMade(null);
        setFailure({ code: error instanceof RequestError ? error.code : "unknown", message: messageOf(error) });
      }
    });
  }, [lastPreviewId, outdatePreview, runAlone]);

  const id = made?.preview.confirmation_id;
  const place = useCallback(() => runAlone(async () => {
    if (!id) return null;
    setPlacing(true);
    const finish = (order: Order) => {
      setMade(null);
      outdateOrder();
      void reload().finally(() => setPlacing(false));
      return order;
    };
    const mark = (problem: PreviewProblem) => setMade((now) => now && { ...now, problem });
    try {
      const result = await api.placeCheckout(id);
      if (result.status === "placed") {
        return finish(result.order);
      }
      setMade({ preview: onLocalClock(result.preview), problem: null, genieId: lastPreviewId });
      announce(result.message);
      setPlacing(false);
      return null;
    } catch (error) {
      void reload();
      if (error instanceof RequestError && error.status >= 400 && error.status < 500) {
        // The server read the request and refused, so nothing was ordered.
        if (error.code.startsWith("preview_")) mark("rejected");
        else {
          setMade(null);
          setFailure({ code: error.code, message: error.message });
        }
        announce(error.message);
        setPlacing(false);
        return null;
      }
      mark("checking");
      const order = await findOutcome(id);
      if (order !== null && order !== "unknown") return finish(order);
      mark(order ?? "not_placed");
      setPlacing(false);
      return null;
    }
  }), [announce, id, lastPreviewId, outdateOrder, reload, runAlone]);

  const isReplaced = made !== null && lastPreviewId !== null && lastPreviewId !== made.genieId;
  const value = useMemo(() => ({
    preview: made?.preview ?? null,
    problem: made?.problem ?? (isReplaced ? "replaced" as const : null),
    failure, isBusy, isPlacing, makePreview, place,
  }), [made, isReplaced, failure, isBusy, isPlacing, makePreview, place]);
  return <CheckoutContext value={value}>{children}</CheckoutContext>;
}
