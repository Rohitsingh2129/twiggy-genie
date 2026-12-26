import { ALLERGEN_LABEL, DIET_LABEL, plural } from "@/lib/format";
import type { CartItem, GroupMember, Order, OrderStatus } from "@/lib/types";

export const STATUS_SENTENCE: Record<OrderStatus, string> = {
  PLACED: "Waiting for the restaurant to accept",
  ACCEPTED: "The restaurant accepted your order",
  PREPARING: "Your food is being prepared",
  OUT_FOR_DELIVERY: "Your food is on its way",
  DELIVERED: "Your food was delivered",
  CANCELLED: "This order was cancelled",
};

export const isActive = (order: Order) => order.status !== "DELIVERED" && order.status !== "CANCELLED";

/** When the food should arrive, worked out from the promised minutes. */
export const expectedAt = (order: Order) =>
  new Date(new Date(order.placed_at).getTime() + order.eta_minutes * 60_000).toISOString();

export const timeOf = (order: Order, status: OrderStatus) =>
  order.timeline.find((step) => step.status === status)?.at;

export const itemsInWords = (items: Pick<CartItem, "name" | "quantity">[]) =>
  items.map((item) => `${item.quantity} × ${item.name}`).join(", ");

/** For lists: the first two dishes, then how many more. */
export function fewItems(items: Pick<CartItem, "name" | "quantity">[]): string {
  const rest = items.length - 2;
  return itemsInWords(items.slice(0, 2)) + (rest > 0 ? ` and ${rest} more` : "");
}

export const dishCount = (items: Pick<CartItem, "quantity">[]) =>
  plural(items.reduce((sum, item) => sum + item.quantity, 0), "dish", "dishes");

export function needsInWords({ diet, allergens }: Pick<GroupMember, "diet" | "allergens">): string {
  const avoids = allergens.map((allergen) => ALLERGEN_LABEL[allergen].toLowerCase()).join(", ");
  return `${DIET_LABEL[diet]}, ${avoids ? `avoids ${avoids}` : "no allergens"}`;
}
