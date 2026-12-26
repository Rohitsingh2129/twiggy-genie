import { askAgain, plural, rupees } from "@/lib/format";
import type { ChatEvent, Dish, ShownPreview } from "@/lib/types";
import { addToCart, buildPreview, removeLine, setQuantity, toCart } from "./cart";
import { PREVIEW_SECONDS } from "./checkout";
import { allergenWords, findRestaurant } from "./data";
import { Failure } from "./failure";
import { listOrders, placeOrder } from "./orders";
import { cuisineOptions, describeSearch, searchDishes } from "./search";
import type { Account, Conversation } from "./store";
import { findPick, isSpecific, nameMatches, normalise, understand, wantsOthers, type Wanted } from "./understand";

/** The demo stand-in for the Python agent. It follows simple rules, streams the
 *  same events and keeps the same promise: no order without a confirmed preview. */
type Events = AsyncGenerator<ChatEvent>;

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
  if (!account.cart.lines.length) return yield* say("Your cart is empty, so there's nothing to preview yet. Tell me what you'd like to eat.");
  if (!account.profile.address) return yield* say("I need a delivery address first. Add one in your profile, then ask me again.");
  const built = yield* tool("preview_order", { cart_version: account.cart.version }, () => {
    const value = buildPreview(account, seconds);
    return { value, summary: `Checked the cart, total ${rupees(value.total)}`, output: { total: value.total, checks: value.checks } };
  });
  yield { type: "preview", ...built };
  const failed = built.checks.find((check) => check.status === "fail");
  yield* say(failed
    ? `I can't place this one: ${failed.detail}. Change the cart and I'll check again.`
    : "Here's your order to check. Nothing is placed until you say yes.");
}

async function* confirm(account: Account, shown: ShownPreview | undefined, signal: AbortSignal): Events {
  const { preview: current } = account;
  // A yes counts only for the exact preview and step the user was looking at.
  const isShown = current?.confirmation_id === shown?.confirmation_id && current?.confirmations_received === shown?.confirmations_received;
  if (!current || !isShown) return yield* say("There's no order waiting for a yes. Ask me to preview your cart first.");
  const isExpired = Date.parse(current.expires_at) < Date.now();
  if (isExpired || current.cart_version !== account.cart.version) {
    account.preview = null;
    yield { type: "error", code: isExpired ? "preview_expired" : "preview_void", message: isExpired ? "That preview ran out of time, so nothing was ordered." : "Your cart changed after that preview, so nothing was ordered." };
    return;
  }
  if (current.checks.some((check) => check.status === "fail")) return yield* say("A safety check failed, so I can't place this order.");
  if (current.requires_extra_confirmation && current.confirmations_received === 0) {
    // A new id, so only a yes to this second question can place the order.
    const again = buildPreview(account, PREVIEW_SECONDS, 1);
    yield { type: "preview", ...again };
    return yield* say(askAgain(again));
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

/** Adds the dish, takes the old one out only after that, and checks the order. */
async function* addDish(account: Account, chat: Conversation, dish: Dish, quantity: number): Events {
  const replaces = account.cart.lines.some((line) => line.dish_id === chat.replaces?.dish_id) ? chat.replaces : null;
  const isWholeSwap = replaces !== null && account.cart.lines.length === 1 && account.cart.lines[0]!.dish_id === replaces.dish_id;
  const error = yield* tool("add_to_cart", { dish_id: dish.id, quantity }, () => {
    try {
      addToCart(account, dish.id, { quantity, replace: isWholeSwap });
      return { value: null, summary: `Added ${quantity} × ${dish.name}`, output: { dish_id: dish.id, quantity } };
    } catch (failure) {
      if (!(failure instanceof Failure)) throw failure;
      return { value: failure.message, ok: false, summary: `Couldn't add ${dish.name}`, output: { code: failure.code, message: failure.message } };
    }
  });
  if (error) return yield* say(`${error} Finish or clear your cart first.`);
  if (replaces) {
    yield* tool("update_cart_item", { dish_id: replaces.dish_id, quantity: 0 }, () => {
      removeLine(account, replaces.dish_id, null);
      return { value: null, summary: `Removed ${replaces.name}`, output: { dish_id: replaces.dish_id } };
    });
  }
  Object.assign(chat, { options: [], replaces: null, focus: dish.id });
  yield { type: "cart", cart: toCart(account) };
  yield* preview(account, PREVIEW_SECONDS);
}

/** Names a reason only when it is true of every dish. */
function explainUnsafe(unsafe: Dish[]): string {
  const start = plural(unsafe.length, "dish matches", "dishes match");
  const shared = unsafe[0]!.conflicts.find((reason) => unsafe.every((dish) => dish.conflicts.includes(reason)));
  if (!shared) return `${start}, but none fit your food rules. `;
  return shared.startsWith("Contains") ? `${start}, but all contain ${shared.slice(9)}. ` : `${start}, but none are ${shared.replace(/^Not /, "")}. `;
}

function* showOptions(account: Account, chat: Conversation, dishes: Dish[], isAlternative: boolean): Generator<ChatEvent> {
  if (account.preview) {
    yield { type: "preview_closed", confirmation_id: account.preview.confirmation_id };
    account.preview = null;
  }
  const { items } = toCart(account);
  const picked = items.find((item) => chat.options.some((dish) => dish.id === item.dish_id));
  const old = picked ?? items.find((item) => item.dish_id === chat.focus) ?? (items.length === 1 ? items[0] : undefined);
  if (!isAlternative) chat.replaces = null;
  else if (picked || !chat.options.length) chat.replaces = old ? { dish_id: old.dish_id, name: old.name } : null;
  chat.options = dishes;
  chat.shown.push(...dishes.map((dish) => dish.id));
  yield { type: "dishes", dishes, replaces: chat.replaces };
}

async function* search(account: Account, chat: Conversation, wanted: Wanted, isAlternative = false): Events {
  const restaurant = wanted.restaurantId ? findRestaurant(wanted.restaurantId) : undefined;
  if (restaurant && restaurant.city !== account.profile.city) {
    return yield* say(`${restaurant.name} is in ${restaurant.city}, and you're in ${account.profile.city}. Want something closer?`);
  }
  if (restaurant && !restaurant.is_open) {
    yield* tool("get_menu", { restaurant_id: restaurant.id }, () => ({
      value: null, summary: `Checked ${restaurant.name}, closed right now`, output: { id: restaurant.id, is_open: false },
    }));
    yield* say(`${restaurant.name} is closed right now. These ${restaurant.cuisine} places are open. `);
    return yield* search(account, chat, { ...wanted, restaurantId: null, cuisine: restaurant.cuisine });
  }

  chat.wanted = wanted;
  const wantedNow = { ...wanted, avoid: [...new Set([...wanted.avoid, ...chat.avoid])] };
  const inCart = account.cart.lines.map((line) => line.dish_id);
  const input = { query: wanted.keywords.join(" ") || wanted.cuisine, max_price: wanted.maxPrice, max_eta: wanted.maxEta, diet: account.profile.diet, avoid: [...new Set([...account.profile.allergens, ...wantedNow.avoid])], city: account.profile.city };
  const result = yield* tool("search_restaurants", input, () => {
    const value = searchDishes(account.profile, wantedNow, isAlternative ? [...chat.shown, ...inCart] : []);
    return { value, summary: `Searched ${describeSearch(wanted)}, ${plural(value.found.length, "option")}`, output: { dishes: brief(value.found) } };
  });

  if (!result.found.length && result.closest && !isAlternative) {
    yield* say(`Nothing that fits costs ${rupees(wanted.maxPrice!)} or less. The closest is ${rupees(result.closest.price)}.`);
    return yield* showOptions(account, chat, [result.closest], false);
  }
  if (!result.found.length && result.unsafe.length && !isAlternative) {
    yield* say(explainUnsafe(result.unsafe));
    const other = searchDishes(account.profile, { ...wantedNow, keywords: [], cuisine: null });
    if (!other.found.length) return;
    yield* say("These are something else, and safe for you.");
    return yield* showOptions(account, chat, other.found, false);
  }
  if (!result.found.length) {
    return yield* say(isAlternative ? "That's everything that matches. Try another taste or a higher limit." : "Nothing in your city matches all of that. Try fewer words or a higher limit.");
  }

  const [best] = result.found;
  const isOneMatch = wanted.keywords.length > 0 && result.found.filter((dish) => nameMatches(dish.name, wanted.keywords)).length === 1;
  if (best && !isAlternative && (wanted.surprise || isOneMatch)) {
    if (wanted.surprise) yield* say(`I picked ${best.name}: ${best.reason}. `);
    return yield* addDish(account, chat, best, wanted.quantity ?? 1);
  }
  yield* say(isAlternative ? "Here are some others. Your cart stays as it is until you pick one." : "Here are the best matches. Which one would you like?");
  yield* showOptions(account, chat, result.found, isAlternative);
}

async function* changeQuantity(account: Account, chat: Conversation, quantity: number): Events {
  const { items } = yield* tool("view_cart", {}, () => ({ value: toCart(account), summary: "Read your cart", output: { dishes: account.cart.lines.length } }));
  if (!items.length) return yield { type: "clarify", question: "Your cart is empty. Which dish would you like?", options: cuisineOptions(account.profile) };
  const added = items.filter((item) => chat.shown.includes(item.dish_id));
  const line = items.find((item) => item.dish_id === chat.focus) ?? (items.length === 1 ? items[0] : added.length === 1 ? added[0] : undefined);
  if (!line) return yield { type: "clarify", question: "Which dish do you mean?", options: items.slice(0, 4).map((item) => item.name) };
  yield* tool("update_cart_item", { dish_id: line.dish_id, quantity }, () => {
    setQuantity(account, line.dish_id, line.person?.id ?? null, quantity);
    return { value: null, summary: `Your cart has ${quantity} × ${line.name}`, output: { dish_id: line.dish_id, quantity } };
  });
  yield { type: "cart", cart: toCart(account) };
  yield* preview(account, PREVIEW_SECONDS);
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
  const isPickingClosest = chat.options.length === 1 && !account.preview;
  if (YES.test(text) && !isPickingClosest) return yield* confirm(account, shown, signal);
  if (NO.test(text) && account.preview) {
    yield { type: "preview_closed", confirmation_id: account.preview.confirmation_id };
    account.preview = null;
    return yield* say("Okay, nothing was ordered. Your cart is still here.");
  }
  if (/quick preview/.test(text)) return yield* preview(account, QUICK_PREVIEW_SECONDS);
  if (/preview|checkout|check out|place (my|the) order/.test(text)) return yield* preview(account, PREVIEW_SECONDS);
  if (/where.*order|track|order status/.test(text)) {
    const latest = listOrders(account)[0];
    if (!latest) return yield* say("You haven't ordered anything yet.");
    yield* say(`Your latest order is from ${latest.restaurant_name}.`);
    return yield { type: "order", order: latest, placed: false };
  }

  const again = text.match(/^make it (\d{1,2}|two|three|four|five)\W*$/);
  if (again) return yield* changeQuantity(account, chat, understand(again[1]!).quantity ?? 2);

  if (/allerg/.test(text)) {
    const added = understand(text.replace(/allergic to|allergy to/, "without")).avoid.filter((it) => !chat.avoid.includes(it));
    chat.avoid.push(...added);
    const unsaved = added.filter((it) => !account.profile.allergens.includes(it));
    if (unsaved.length) yield { type: "save_allergens", allergens: unsaved };
    if (added.length && !isSpecific(understand(text.replace(/.*allerg\S*(?: to \S+)?/, "")))) {
      return yield* say(`Noted. I'll leave out ${allergenWords(added)} in this chat.`);
    }
  }

  const pick = findPick(text, chat.options);
  if (pick) return yield* addDish(account, chat, pick, understand(message).quantity ?? chat.wanted?.quantity ?? 1);

  if (wantsOthers(text)) {
    const last = chat.wanted ?? understand("");
    const { items } = toCart(account);
    const prices = (chat.options.length ? chat.options : items).map((it) => it.price);
    const isCheaper = /cheaper|sasta|सस्ता/.test(text) && prices.length > 0;
    const others = { ...last, surprise: false, maxPrice: isCheaper ? Math.min(...prices) - 1 : chat.limit };
    yield* search(account, chat, isCheaper ? { ...others, sortBy: "price" } : others, true);
    chat.wanted = last;
    return;
  }

  const request = chat.pending ? `${chat.pending} ${message}` : message;
  const wanted = understand(request);
  if (!isSpecific(wanted) && !wanted.spicy) {
    chat.pending = request;
    return yield { type: "clarify", question: "What are you in the mood for?", options: cuisineOptions(account.profile) };
  }
  chat.pending = null;
  if (/no (?:limit|budget)/.test(text)) chat.limit = null;
  if (wanted.maxPrice) {
    chat.limit = wanted.maxPrice;
    account.cart.budget = wanted.maxPrice;
    account.cart.version++;
    yield { type: "cart", cart: toCart(account) };
  }
  yield* search(account, chat, { ...wanted, maxPrice: chat.limit });
}

export async function* chatEvents(account: Account, request: ChatRequest): Events {
  const { conversationId } = request;
  const chat = account.conversations.get(conversationId) ?? {
    pending: null, hasDropped: false, wanted: null, options: [], shown: [], replaces: null, focus: null, limit: null, avoid: [],
  };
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

