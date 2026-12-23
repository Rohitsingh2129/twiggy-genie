"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, messageOf, RequestError } from "@/lib/api";
import { rupees } from "@/lib/format";
import type { Cart, CartItem, Dish } from "@/lib/types";
import { useNotices } from "./notices";
import { useProfile } from "./profile";

type Line = Pick<CartItem, "dish_id" | "name" | "person">;

interface CartState {
  cart: Cart | null;
  error: string | null;
  /** Id of the dish being changed right now, to disable its buttons. */
  busyDish: string | null;
  add: (dish: Dish) => Promise<void>;
  setQuantity: (line: Line, quantity: number) => Promise<void>;
  remove: (line: Line) => Promise<void>;
  /** Takes a newer cart from the chat stream. Older ones are ignored. */
  receive: (cart: Cart) => void;
  reload: () => Promise<void>;
  /** A dish from another restaurant, waiting for the user to decide. */
  replacing: { dish: Dish; message: string } | null;
  confirmReplace: () => Promise<void>;
  cancelReplace: () => void;
}
const CartContext = createContext<CartState | null>(null);

export function useCart(): CartState {
  const value = useContext(CartContext);
  if (!value) throw new Error("useCart needs CartProvider");
  return value;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { announce, notify } = useNotices();
  const { profile } = useProfile();
  const [cart, setCart] = useState<Cart | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyDish, setBusyDish] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<CartState["replacing"]>(null);

  const receive = useCallback((next: Cart) => {
    setError(null);
    setCart((now) => (now && now.version > next.version ? now : next));
  }, []);

  const reload = useCallback(
    () => api.getCart().then(receive, (problem) => setError(messageOf(problem))),
    [receive],
  );

  // Loads at the start, and again when the profile changes, because the budget comes from it.
  useEffect(() => { void reload(); }, [profile, reload]);

  /** Runs one change, then tells the user what happened. */
  const change = useCallback(async (dishId: string, request: () => Promise<Cart>, done: string) => {
    setBusyDish(dishId);
    try {
      const next = await request();
      receive(next);
      announce(`${done}. Subtotal ${rupees(next.subtotal)}.`);
    } finally {
      setBusyDish(null);
    }
  }, [announce, receive]);

  const add = useCallback(async (dish: Dish) => {
    try {
      await change(dish.id, () => api.addItem(dish.id, 1), `Added ${dish.name}`);
    } catch (problem) {
      if (problem instanceof RequestError && problem.code === "different_restaurant") {
        setReplacing({ dish, message: problem.message });
      } else notify(messageOf(problem));
    }
  }, [change, notify]);

  const confirmReplace = useCallback(async () => {
    if (!replacing) return;
    const { dish } = replacing;
    setReplacing(null);
    await change(dish.id, () => api.addItem(dish.id, 1, true), `Started a new ticket with ${dish.name}`)
      .catch((problem) => notify(messageOf(problem)));
  }, [change, notify, replacing]);

  const setQuantity = useCallback((line: Line, quantity: number) =>
    change(line.dish_id, () => api.setQuantity(line.dish_id, quantity, line.person?.id), `${line.name}, quantity ${quantity}`)
      .catch((problem) => notify(messageOf(problem))), [change, notify]);

  const remove = useCallback((line: Line) =>
    change(line.dish_id, () => api.removeItem(line.dish_id, line.person?.id), `Removed ${line.name}`)
      .catch((problem) => notify(messageOf(problem))), [change, notify]);

  const cancelReplace = useCallback(() => setReplacing(null), []);
  const value = useMemo(
    () => ({ cart, error, busyDish, add, setQuantity, remove, receive, reload, replacing, confirmReplace, cancelReplace }),
    [cart, error, busyDish, add, setQuantity, remove, receive, reload, replacing, confirmReplace, cancelReplace],
  );
  return <CartContext value={value}>{children}</CartContext>;
}
