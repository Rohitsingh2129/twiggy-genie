import { rupees } from "@/lib/format";
import type { Alternative, Cart, CartItem, Person, Preview, Profile, SafetyCheck } from "@/lib/types";
import { allergenWords, clashingAllergens, conflictsFor, dishes, findDish, findRestaurant, fitsDiet, toDish } from "./data";
import { Failure } from "./failure";
import { store, type Account, type CartLine } from "./store";

export const EXTRA_CONFIRMATION_ABOVE = 2000;
const MAX_QUANTITY = 50;

function toItem(line: CartLine): CartItem {
  const dish = findDish(line.dish_id)!;
  return {
    dish_id: dish.id, name: dish.name, veg_type: dish.veg_type, price: dish.price,
    quantity: line.quantity, line_total: dish.price * line.quantity, person: line.person,
  };
}

export function toCart({ cart }: Account): Cart {
  const items = cart.lines.map(toItem);
  const group = cart.groupCode ? store.groups.get(cart.groupCode) : undefined;
  const restaurantId = group?.restaurant_id ?? findDish(cart.lines[0]?.dish_id ?? "")?.restaurant_id ?? null;
  return {
    version: cart.version,
    restaurant_id: restaurantId,
    restaurant_name: restaurantId ? findRestaurant(restaurantId)!.name : null,
    items,
    subtotal: items.reduce((sum, item) => sum + item.line_total, 0),
    budget: cart.budget ?? null,
    group_code: cart.groupCode,
  };
}

const samePerson = (line: CartLine, personId: string | null) => (line.person?.id ?? null) === personId;

function checkQuantity(quantity: unknown): number {
  if (!Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > MAX_QUANTITY) {
    throw new Failure(422, "bad_quantity", `Choose a quantity from 1 to ${MAX_QUANTITY}.`);
  }
  return quantity as number;
}

interface AddOptions {
  quantity: unknown;
  replace?: boolean;
  /** The friend adding this in a group order, with their own needs. */
  member?: Person & Pick<Profile, "diet" | "allergens">;
}

export function addToCart(account: Account, dishId: string, { quantity, replace, member }: AddOptions): void {
  const dish = findDish(dishId);
  if (!dish) throw new Failure(404, "dish_not_found", "That dish is no longer on the menu.");
  const amount = checkQuantity(quantity);
  const restaurant = findRestaurant(dish.restaurant_id)!;
  if (!restaurant.is_open) throw new Failure(409, "restaurant_closed", `${restaurant.name} is closed right now.`);

  const conflicts = conflictsFor(dish, member ?? account.profile);
  if (conflicts.length) {
    throw new Failure(422, "conflict", `${dish.name} wasn't added. ${conflicts.join(". ")}.`);
  }

  const cart = toCart(account);
  if (cart.restaurant_id && cart.restaurant_id !== dish.restaurant_id) {
    if (cart.group_code) {
      throw new Failure(409, "group_restaurant", `This group order is for ${cart.restaurant_name} only.`);
    }
    if (!replace) {
      throw new Failure(409, "different_restaurant", `Your ticket has dishes from ${cart.restaurant_name}. One order comes from one restaurant.`);
    }
    account.cart.lines = [];
  }

  const line = account.cart.lines.find((it) => it.dish_id === dishId && samePerson(it, member?.id ?? null));
  if (line) line.quantity = checkQuantity(line.quantity + amount);
  else {
    const person = member ? { id: member.id, name: member.name } : null;
    const needs = member ? { diet: member.diet, allergens: member.allergens } : null;
    account.cart.lines.push({ dish_id: dishId, quantity: amount, person, needs });
  }
  account.cart.version++;
}

export function setQuantity(account: Account, dishId: string, personId: string | null, quantity: unknown): void {
  const line = account.cart.lines.find((it) => it.dish_id === dishId && samePerson(it, personId));
  if (!line) throw new Failure(404, "not_in_cart", "That dish is no longer on your ticket.");
  line.quantity = checkQuantity(quantity);
  account.cart.version++;
}

export function removeLine(account: Account, dishId: string, personId: string | null): void {
  const kept = account.cart.lines.filter((it) => it.dish_id !== dishId || !samePerson(it, personId));
  if (kept.length === account.cart.lines.length) return;
  account.cart.lines = kept;
  account.cart.version++;
}

export function clearCart(account: Account): void {
  Object.assign(account.cart, { lines: [], groupCode: null, budget: account.profile.default_budget });
  account.cart.version++;
}

/** "23:00" becomes "11 pm". Opening hours in the data are always whole hours. */
function hourInWords(time: string): string {
  const hour = Number(time.slice(0, 2));
  return `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;
}

function safetyChecks(account: Account, total: number, eta: number): SafetyCheck[] {
  const { lines, budget } = account.cart;
  const pairs = lines.map((line) => ({ dish: findDish(line.dish_id)!, needs: line.needs ?? account.profile }));
  const wrongDiet = pairs.filter(({ dish, needs }) => !fitsDiet(dish, needs));
  const unsafe = pairs.filter(({ dish, needs }) => clashingAllergens(dish, needs).length > 0);
  const avoided = [...new Set(pairs.flatMap(({ needs }) => needs.allergens))];
  const restaurant = findRestaurant(pairs[0]!.dish.restaurant_id)!;

  return [
    wrongDiet.length
      ? { name: "diet", status: "fail", detail: `${wrongDiet[0]!.dish.name} doesn't fit the saved diet` }
      : { name: "diet", status: "pass", detail: "Every dish fits the saved diet" },
    unsafe.length
      ? { name: "allergens", status: "fail", detail: `${unsafe[0]!.dish.name} contains ${allergenWords(unsafe[0]!.dish.allergens)}` }
      : { name: "allergens", status: "pass", detail: lines.some((line) => line.person) ? "Each person's dishes avoid the allergens they told us" : avoided.length ? `No ${allergenWords(avoided)} listed in any dish` : "No allergens saved in your profile" },
    budget !== null && total > budget
      ? { name: "budget", status: "warn", detail: `${rupees(total - budget)} over your ${rupees(budget)} budget` }
      : { name: "budget", status: "pass", detail: budget === null ? "No budget set" : `Within your ${rupees(budget)} budget` },
    eta > 40
      ? { name: "eta", status: "warn", detail: `About ${eta} minutes, longer than usual` }
      : { name: "eta", status: "pass", detail: `About ${eta} minutes` },
    restaurant.is_open
      ? { name: "restaurant_open", status: "pass", detail: `${restaurant.name} is open until ${hourInWords(restaurant.closes_at)}` }
      : { name: "restaurant_open", status: "fail", detail: `${restaurant.name} is closed` },
  ];
}

/** Up to three safe swaps of one line that bring the total within budget. */
function findAlternatives(account: Account, total: number): Alternative[] {
  const { lines, budget } = account.cart;
  if (budget === null || total <= budget) return [];
  const inCart = new Set(lines.map((line) => line.dish_id));
  const menu = dishes.filter((dish) => dish.restaurant_id === findDish(lines[0]!.dish_id)!.restaurant_id && !inCart.has(dish.id));
  return menu.flatMap((dish) => lines
    .filter((line) => !conflictsFor(dish, line.needs ?? account.profile).length)
    .map((line) => {
      const old = findDish(line.dish_id)!;
      return {
        dish_id: dish.id, name: dish.name, veg_type: dish.veg_type, price: dish.price, quantity: line.quantity,
        replaces: { dish_id: old.id, name: old.name }, new_total: total + (dish.price - old.price) * line.quantity, rating: dish.rating,
      };
    })
    .filter((swap) => swap.new_total <= budget)
    .sort((a, b) => b.new_total - a.new_total)
    .slice(0, 1))
    .sort((a, b) => b.rating - a.rating || b.new_total - a.new_total)
    .slice(0, 3)
    .map(({ rating: _, ...swap }) => swap);
}

export function buildPreview(account: Account, secondsValid: number, confirmationsReceived = 0): Preview {
  const cart = toCart(account);
  const extraReasons: Preview["extra_reasons"] = [];
  if (cart.subtotal > EXTRA_CONFIRMATION_ABOVE) extraReasons.push("large_order");
  if (cart.budget !== null && cart.subtotal > cart.budget) extraReasons.push("over_budget");
  const eta = Math.max(...cart.items.map((item) => toDish(findDish(item.dish_id)!, account.profile).eta_minutes));
  account.preview = {
    confirmation_id: crypto.randomUUID(),
    cart_version: cart.version,
    restaurant_name: cart.restaurant_name!,
    items: cart.items,
    address: `${account.profile.address}, ${account.profile.city}`,
    eta_minutes: eta,
    total: cart.subtotal,
    expires_at: new Date(Date.now() + secondsValid * 1000).toISOString(),
    expires_in_seconds: secondsValid,
    requires_extra_confirmation: extraReasons.length > 0,
    extra_reasons: extraReasons,
    alternatives: findAlternatives(account, cart.subtotal),
    confirmations_received: confirmationsReceived,
    checks: safetyChecks(account, cart.subtotal, eta),
  };
  return account.preview;
}
