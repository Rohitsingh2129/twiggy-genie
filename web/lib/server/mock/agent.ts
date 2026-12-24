import { rupees } from "@/lib/format";
import type { ChatEvent, Dish, ShownPreview } from "@/lib/types";
import { addToCart, buildPreview, EXTRA_CONFIRMATION_ABOVE, setQuantity, toCart } from "./cart";
import { findRestaurant } from "./data";
import { Failure } from "./failure";
import { listOrders, placeOrder } from "./orders";
import { cuisineOptions, describeSearch, searchDishes } from "./search";
import type { Account, Conversation } from "./store";
import { isSpecific, normalise, understand, type Wanted } from "./understand";

/** The demo stand-in for the Python agent. It follows simple rules, streams the
 *  same events and keeps the same promise: no order without a confirmed preview. */
type Events = AsyncGenerator<ChatEvent>;

const PREVIEW_SECONDS = 300;
const QUICK_PREVIEW_SECONDS = 8;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function* say(text: string): Events {
  for (const word of text.split(/(?<= )/)) {
    await pause(22);
    yield { type: "text_delta", text: word };
  }
}

let toolCount = 0;
/** Runs one tool and reports its start and end, like the real agent will. */
async function* tool<T>(name: string, input: unknown, run: () => { summary: string; output: unknown; ok?: boolean; value: T }): AsyncGenerator<ChatEvent, T> {
  const id = `t${++toolCount}`;
  const started = Date.now();
  yield { type: "tool_start", id, name, input };
  await pause(350 + Math.random() * 500);
  const { summary, output, ok = true, value } = run();
  yield { type: "tool_end", id, summary, output, ok, duration_ms: Date.now() - started };
  return value;
}

const brief = (dishes: Dish[]) => dishes.map(({ id, name, restaurant_name, price }) => ({ id, name, restaurant_name, price }));

async function* preview(account: Account, seconds: number): Events {
  if (!account.cart.lines.length) return yield* say("Your ticket is empty, so there's nothing to preview yet. Tell me what you'd like to eat.");
  if (!account.profile.address) return yield* say("I need a delivery address first. Add one in your profile, then ask me again.");
  const built = yield* tool("create_preview", { cart_version: account.cart.version }, () => {
    const value = buildPreview(account, seconds);
    return { value, summary: `Checked the ticket, total ${rupees(value.total)}`, output: { total: value.total, checks: value.checks } };
  });
  yield { type: "preview", ...built };
  const failed = built.checks.find((check) => check.status === "fail");
  yield* say(failed
    ? `I can't place this one: ${failed.detail}. Change the ticket and I'll check again.`
    : "Here's your order to check. Nothing is placed until you say yes.");
}

async function* confirm(account: Account, shown: ShownPreview | undefined, signal: AbortSignal): Events {
  const { preview: current } = account;
  // A yes counts only for the exact preview and step the user was looking at.
  const isShown = current?.confirmation_id === shown?.confirmation_id && current?.confirmations_received === shown?.confirmations_received;
  if (!current || !isShown) return yield* say("There's no order waiting for a yes. Ask me to preview your ticket first.");
  const isExpired = Date.parse(current.expires_at) < Date.now();
  if (isExpired || current.cart_version !== account.cart.version) {
    account.preview = null;
    yield { type: "error", code: isExpired ? "preview_expired" : "preview_void", message: isExpired ? "That preview ran out of time, so nothing was ordered." : "Your ticket changed after that preview, so nothing was ordered." };
    return;
  }
  if (current.checks.some((check) => check.status === "fail")) return yield* say("A safety check failed, so I can't place this order.");
  if (current.requires_extra_confirmation && current.confirmations_received === 0) {
    // A new id, so only a yes to this second question can place the order.
    const again = buildPreview(account, PREVIEW_SECONDS, 1);
    yield { type: "preview", ...again };
    const why = again.extra_reasons.map((reason) => (reason === "large_order" ? `above ${rupees(EXTRA_CONFIRMATION_ABOVE)}` : "over your budget")).join(" and ");
    return yield* say(`This order is ${why}. Say yes once more to place the ${rupees(again.total)} order.`);
  }
  const order = yield* tool("place_order", { confirmation_id: current.confirmation_id }, () => {
    // The user pressed Stop or lost the connection, so they can't see the result.
    if (signal.aborted) throw new Error("Demo: the browser has gone");
    const value = placeOrder(account);
    return { value, summary: `Placed order ${value.id} with ${value.restaurant_name}`, output: { order_id: value.id, status: value.status } };
  });
  yield { type: "order", order, placed: true };
  yield { type: "cart", cart: toCart(account) };
  yield* say(`Done. ${order.restaurant_name} has your order, and it should reach you in about ${order.eta_minutes} minutes.`);
}

async function* addDish(account: Account, dish: Dish, quantity: number): Events {
  const error = yield* tool("add_to_cart", { dish_id: dish.id, quantity }, () => {
    try {
      addToCart(account, dish.id, { quantity });
      return { value: null, summary: `Added ${quantity} × ${dish.name}`, output: { dish_id: dish.id, quantity } };
    } catch (failure) {
      if (!(failure instanceof Failure)) throw failure;
      return { value: failure.message, ok: false, summary: `Couldn't add ${dish.name}`, output: { code: failure.code, message: failure.message } };
    }
  });
  if (error) return yield* say(`${error} Finish or clear your ticket first.`);
  yield { type: "cart", cart: toCart(account) };
  yield* say(`${quantity} × ${dish.name} from ${dish.restaurant_name} is on your ticket.`);
}

async function* search(account: Account, wanted: Wanted, message: string): Events {
  const restaurant = wanted.restaurantId ? findRestaurant(wanted.restaurantId) : undefined;
  if (restaurant && restaurant.city !== account.profile.city) {
    return yield* say(`${restaurant.name} is in ${restaurant.city}, and you're in ${account.profile.city}. Want something closer?`);
  }
  if (restaurant && !restaurant.is_open) {
    yield* tool("get_restaurant", { restaurant_id: restaurant.id }, () => ({
      value: null, summary: `Checked ${restaurant.name}, closed right now`, output: { id: restaurant.id, is_open: false },
    }));
    yield* say(`${restaurant.name} is closed right now. These ${restaurant.cuisine} places are open.`);
    return yield* search(account, { ...wanted, restaurantId: null, cuisine: restaurant.cuisine }, message);
  }

  if (wanted.maxPrice) {
    account.cart.budget = wanted.maxPrice;
    account.cart.version++;
    yield { type: "cart", cart: toCart(account) };
  }
  const input = { query: wanted.keywords.join(" ") || wanted.cuisine, max_price: wanted.maxPrice, max_eta: wanted.maxEta, diet: account.profile.diet, avoid: [...new Set([...account.profile.allergens, ...wanted.avoid])], city: account.profile.city };
  const result = yield* tool("search_dishes", input, () => {
    const value = searchDishes(account.profile, wanted);
    return { value, summary: `Searched ${describeSearch(wanted)}, ${value.total} found${value.unsafe.length ? `, ${value.unsafe.length} left out` : ""}`, output: { total: value.total, dishes: brief(value.found) } };
  });

  if (!result.found.length && result.unsafe.length) {
    const reason = result.unsafe[0]!.conflicts.join(" and ").toLowerCase();
    yield* say(`I won't add ${wanted.keywords.join(" ") || "that"}, because every match ${reason.startsWith("contains") ? reason : `is ${reason}`} and your profile says to avoid it. `);
    const other = searchDishes(account.profile, { ...wanted, keywords: [], cuisine: null });
    if (!other.found.length) return;
    yield* say("These are safe for you instead.");
    return yield { type: "dishes", dishes: other.found };
  }
  if (!result.found.length) {
    return yield { type: "clarify", question: "Nothing matches all of that. What should I change?", options: cuisineOptions(account.profile) };
  }
  const best = result.found[0]!;
  const wantsAdded = (wanted.keywords.length > 0 || wanted.surprise) && (wanted.quantity !== null || /\b(add|order)\b/.test(message));
  if (wantsAdded) {
    yield* addDish(account, best, wanted.quantity ?? 1);
    if (/\border\b/.test(message) && account.cart.lines.length) yield* preview(account, PREVIEW_SECONDS);
    return;
  }
  yield* say(result.unsafe.length ? `Here are the best matches. I left out ${result.unsafe.length} that don't suit your profile.` : "Here are the best matches near you.");
  yield { type: "dishes", dishes: result.found };
}

const YES = /^(yes|yep|haan|haan ?ji|हाँ|हां|confirm)(,? (please|place it|place the order))?[.! ]*$/;
const NO = /^(no|nope|nahi|नहीं)(\s|[,.!]|$)/;

export interface ChatRequest {
  conversationId: string;
  message: string;
  shown: ShownPreview | undefined;
  signal: AbortSignal;
}

async function* respond(account: Account, chat: Conversation, { message, shown, signal }: ChatRequest): Events {
  const text = normalise(message).trim();

  if (/network error/.test(text) && !chat.hasDropped) {
    chat.hasDropped = true;
    yield* say("Let me look at what's");
    throw new Error("Demo: the connection drops here");
  }
  if (YES.test(text)) return yield* confirm(account, shown, signal);
  if (NO.test(text) && account.preview) {
    yield { type: "preview_closed", confirmation_id: account.preview.confirmation_id };
    account.preview = null;
    return yield* say("Okay, nothing was ordered. Your ticket is still here.");
  }
  if (/quick preview/.test(text)) return yield* preview(account, QUICK_PREVIEW_SECONDS);
  if (/preview|checkout|check out|place (my|the) order/.test(text)) return yield* preview(account, PREVIEW_SECONDS);
  if (/where.*order|track|order status/.test(text)) {
    const latest = listOrders(account)[0];
    if (!latest) return yield* say("You haven't ordered anything yet.");
    yield* say(`Your latest order is from ${latest.restaurant_name}.`);
    return yield { type: "order", order: latest, placed: false };
  }

  const again = text.match(/make it (\d{1,2}|two|three|four|five)/);
  if (again && account.cart.lines.length === 1) {
    const quantity = understand(again[1]!).quantity ?? 2;
    const line = account.cart.lines[0]!;
    setQuantity(account, line.dish_id, line.person?.id ?? null, quantity);
    yield { type: "cart", cart: toCart(account) };
    return yield* say(`Changed to ${quantity}.`);
  }

  const request = chat.pending ? `${chat.pending} ${message}` : message;
  const wanted = understand(request);
  if (!isSpecific(wanted)) {
    chat.pending = request;
    const question = again ? "Which dish do you mean?" : "What are you in the mood for?";
    return yield { type: "clarify", question, options: cuisineOptions(account.profile) };
  }
  chat.pending = null;
  yield* search(account, wanted, request.toLowerCase());
}

export async function* chatEvents(account: Account, request: ChatRequest): Events {
  const { conversationId } = request;
  const chat = account.conversations.get(conversationId) ?? { pending: null, hasDropped: false };
  account.conversations.set(conversationId, chat);
  await pause(300);
  try {
    yield* respond(account, chat, request);
  } catch (error) {
    // Ending without "done" is how a dropped connection looks to the browser.
    if (error instanceof Error && error.message.startsWith("Demo:")) return;
    yield { type: "error", code: "agent_error", message: "Something went wrong on our side. Try again." };
  }
  yield { type: "done" };
}

