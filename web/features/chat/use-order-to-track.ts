import type { Order } from "@/lib/types";
import { useCart } from "@/state/cart";
import { useChat } from "@/state/chat";
import { hasJustPlaced } from "./has-just-placed";

/** Genie's last order, until the cart has dishes again. */
export function useOrderToTrack(): Order | null {
  const { messages, isStreaming, placedOrder } = useChat();
  const { cart } = useCart();
  // The news that the order emptied the cart comes a moment after the order.
  const isEmptying = isStreaming && hasJustPlaced(messages);
  return isEmptying || cart?.items.length === 0 ? placedOrder : null;
}
