import { api } from "./api";
import type { Order } from "./types";

/** After a cut-off reply, only the order list can say whether an order was placed. */
export async function findOutcome(confirmationId: string): Promise<Order | null | "unknown"> {
  await new Promise((resolve) => setTimeout(resolve, 1500)); // Lets the server finish.
  try {
    return (await api.getOrders()).find((order) => order.confirmation_id === confirmationId) ?? null;
  } catch {
    return "unknown";
  }
}
