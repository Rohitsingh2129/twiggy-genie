import { ORDER_STEPS, type Order, type OrderStatus, type ReorderResult, type UsualOrder } from "@/lib/types";
import { addToCart, clearCart, toCart } from "./cart";
import { conflictsFor, dishes, findDish, findRestaurant, fitsDiet, restaurants, clashingAllergens } from "./data";
import { Failure } from "./failure";
import { newOrderId, store, type Account, type StoredOrder } from "./store";

/** Seconds after placing when each step is reached. Much faster than real life. */
const STEP_AT_SECONDS = [0, 12, 40, 75, 115];
const MINUTE = 60_000;

export function toOrder(order: StoredOrder): Order {
  const end = order.cancelledAt ?? Date.now();
  const timeline: Order["timeline"] = ORDER_STEPS
    .map((status, i) => ({ status: status as OrderStatus, time: i === 0 ? order.placedAt : order.movesFrom + STEP_AT_SECONDS[i]! * 1000 }))
    .filter((step) => step.time <= end)
    .map((step) => ({ status: step.status, at: new Date(step.time).toISOString() }));
  if (order.cancelledAt) timeline.push({ status: "CANCELLED", at: new Date(order.cancelledAt).toISOString() });
  const status = timeline.at(-1)!.status;
  return {
    id: order.id, confirmation_id: order.confirmation_id, restaurant_id: order.restaurant_id, restaurant_name: order.restaurant_name,
    items: order.items, total: order.total, address: order.address, status,
    placed_at: new Date(order.placedAt).toISOString(), eta_minutes: order.eta_minutes, timeline,
    can_cancel: status === "PLACED" || status === "ACCEPTED",
  };
}

export const listOrders = (account: Account) =>
  [...account.orders].sort((a, b) => b.placedAt - a.placedAt).map(toOrder);

export function findOrder(account: Account, id: string): StoredOrder {
  const order = account.orders.find((it) => it.id === id);
  if (!order) throw new Failure(404, "order_not_found", "We couldn't find that order.");
  return order;
}

export function cancelOrder(account: Account, id: string): Order {
  const order = findOrder(account, id);
  if (!toOrder(order).can_cancel) {
    throw new Failure(409, "too_late", "The kitchen has already started, so this order can't be cancelled.");
  }
  order.cancelledAt = Date.now();
  return toOrder(order);
}

/** Called only by the chat agent, after the user has confirmed a valid preview. */
export function placeOrder(account: Account): Order {
  const { preview } = account;
  const cart = toCart(account);
  const now = Date.now();
  const order: StoredOrder = {
    id: newOrderId(), confirmation_id: preview!.confirmation_id, restaurant_id: cart.restaurant_id!, restaurant_name: cart.restaurant_name!,
    items: cart.items, total: preview!.total, address: preview!.address, eta_minutes: preview!.eta_minutes,
    placedAt: now, movesFrom: now, cancelledAt: null,
  };
  account.orders.push(order);
  const group = cart.group_code ? store.groups.get(cart.group_code) : undefined;
  if (group) group.status = "ordered";
  account.preview = null;
  clearCart(account);
  return toOrder(order);
}

/** Sends the order each time its status changes, until it is finished. */
export async function* orderEvents(account: Account, id: string, signal: AbortSignal) {
  let last = "";
  while (!signal.aborted) {
    const order = toOrder(findOrder(account, id));
    if (order.status !== last) yield { type: "order", order, placed: false };
    last = order.status;
    if (last === "DELIVERED" || last === "CANCELLED") break;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  yield { type: "done" };
}

/** Gives an account some history that respects its city, diet and allergens. */
export function addSampleOrders(account: Account): void {
  const { profile } = account;
  const local = restaurants.filter((it) => it.city === profile.city && it.is_open);
  const ages = [9 * 24 * 60, 4 * 24 * 60, 30 * 60, 3];
  ages.forEach((minutesAgo, i) => {
    const restaurant = local[(i === 2 ? 0 : i) * 2]!;
    const menu = dishes.filter((dish) => dish.restaurant_id === restaurant.id && fitsDiet(dish, profile) && !clashingAllergens(dish, profile).length);
    const items = menu.slice(0, 2).map((dish, j) => ({
      dish_id: dish.id, name: dish.name, veg_type: dish.veg_type, price: dish.price,
      quantity: j + 1, line_total: dish.price * (j + 1), person: null,
    }));
    if (!items.length) return;
    const placedAt = Date.now() - minutesAgo * MINUTE;
    const isLatest = i === ages.length - 1;
    account.orders.push({
      id: newOrderId(), confirmation_id: null, restaurant_id: restaurant.id, restaurant_name: restaurant.name, items,
      total: items.reduce((sum, item) => sum + item.line_total, 0),
      address: `${profile.address}, ${profile.city}`, eta_minutes: restaurant.eta_minutes, placedAt,
      // The latest one waits half an hour before moving so there is time to cancel it.
      movesFrom: isLatest ? Date.now() + 30 * MINUTE : placedAt,
      cancelledAt: null,
    });
  });
}

/** Past orders grouped by the same dishes, most ordered first. */
export function usualOrders(account: Account): UsualOrder[] {
  const groups = new Map<string, StoredOrder[]>();
  for (const order of account.orders.filter((it) => toOrder(it).status === "DELIVERED")) {
    const key = order.items.map((item) => `${item.dish_id}x${item.quantity}`).sort().join();
    groups.set(key, [...(groups.get(key) ?? []), order]);
  }
  return [...groups.values()].sort((a, b) => b.length - a.length).slice(0, 3).map((same) => ({
    order_id: same[0]!.id, restaurant_name: same[0]!.restaurant_name,
    items: same[0]!.items.map(({ dish_id, name, quantity, veg_type }) => ({ dish_id, name, quantity, veg_type })),
    total: same[0]!.total, times_ordered: same.length,
    available: findRestaurant(same[0]!.restaurant_id)!.is_open,
  }));
}

export function reorder(account: Account, id: string): ReorderResult {
  const order = findOrder(account, id);
  const restaurant = findRestaurant(order.restaurant_id)!;
  if (account.cart.groupCode) throw new Failure(409, "group_open", "Finish or close your group order first.");
  if (!restaurant.is_open) throw new Failure(409, "restaurant_closed", `${restaurant.name} is closed right now.`);
  const skipped: ReorderResult["skipped"] = [];
  account.cart.lines = [];
  account.cart.version++;
  for (const item of order.items) {
    const reasons = conflictsFor(findDish(item.dish_id)!, account.profile);
    if (reasons.length) skipped.push({ name: item.name, reason: reasons.join(". ") });
    else addToCart(account, item.dish_id, { quantity: item.quantity });
  }
  return { cart: toCart(account), skipped };
}
