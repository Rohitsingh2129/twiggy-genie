import { ALLERGENS, CITIES, DIETS, type Profile, type ShownPreview } from "@/lib/types";
import { errorResponse, sseResponse } from "../responses";
import { chatEvents } from "./agent";
import { addToCart, removeLine, setQuantity, toCart } from "./cart";
import { dishes, findRestaurant, restaurants, toDish } from "./data";
import { attackReport, suggestions } from "./extras";
import { Failure } from "./failure";
import { changeGroupItem, closeGroup, createGroup, getGroup, groupMenu, joinGroup } from "./groups";
import { addSampleOrders, cancelOrder, findOrder, listOrders, orderEvents, reorder, toOrder, usualOrders } from "./orders";
import { accountFor, createAccount, findByEmail, passwordMatches, startSession, store, type Account } from "./store";

export interface MockRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  body: string | undefined;
  token: string | null;
  guestToken: string | null;
  signal: AbortSignal;
}
type Body = Record<string, unknown>;

export const DEMO_LOGIN = { email: "demo@twiggy.example", password: "genie-demo" };

function ensureDemoAccount(): void {
  if (findByEmail(DEMO_LOGIN.email)) return;
  const account = createAccount("Asha", DEMO_LOGIN.email, DEMO_LOGIN.password);
  Object.assign(account.profile, { address: "14 Lake View Road, Indiranagar", diet: "veg", allergens: ["peanut"], default_budget: 600 });
  account.cart.budget = 600;
  addSampleOrders(account);
}

function signUp({ name, email, password }: Body) {
  const cleanName = String(name ?? "").trim();
  const cleanEmail = String(email ?? "").trim();
  if (!cleanName) throw new Failure(422, "name_missing", "Enter your name.");
  if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) throw new Failure(422, "bad_email", "Enter an email address like name@example.com.");
  if (String(password ?? "").length < 8) throw new Failure(422, "weak_password", "Use a password with at least 8 characters.");
  if (findByEmail(cleanEmail)) throw new Failure(409, "email_taken", "That email already has an account. Log in instead.");
  return signedIn(createAccount(cleanName.slice(0, 60), cleanEmail, String(password)));
}

function logIn({ email, password }: Body) {
  const account = findByEmail(String(email ?? "").trim());
  if (!account || !passwordMatches(account, String(password ?? ""))) {
    throw new Failure(401, "bad_login", "That email and password don't match.");
  }
  return signedIn(account);
}

function signedIn(account: Account) {
  const { name, email } = account.profile;
  return Response.json({ token: startSession(account), user: { id: account.id, name, email } });
}

function saveProfile(account: Account, body: Body): Profile {
  const next = body as unknown as Profile;
  if (!String(next.name ?? "").trim()) throw new Failure(422, "name_missing", "Enter your name.");
  if (!String(next.address ?? "").trim()) throw new Failure(422, "address_missing", "Enter a delivery address.");
  if (!next.diet || !DIETS.includes(next.diet)) throw new Failure(422, "bad_diet", "Choose what you eat: veg, Jain, eggetarian or non-veg.");
  const budget = next.default_budget;
  if (budget !== null && (!Number.isInteger(budget) || budget < 50)) throw new Failure(422, "bad_budget", "Enter a budget of at least ₹50, or leave it empty.");
  // Dishes from one city can't be delivered in another.
  if (next.city !== account.profile.city) {
    if (account.cart.groupCode) closeGroup(account, account.cart.groupCode);
    account.cart.lines = [];
  }
  Object.assign(account.profile, {
    name: next.name.trim().slice(0, 60), address: next.address.trim().slice(0, 200), default_budget: budget,
    city: CITIES.includes(next.city) ? next.city : account.profile.city,
    diet: next.diet,
    allergens: ALLERGENS.filter((allergen) => next.allergens?.includes(allergen)),
  });
  account.cart.budget = budget;
  account.cart.version++;
  if (!account.orders.length) addSampleOrders(account);
  return account.profile;
}

function searchRestaurants(account: Account, query: URLSearchParams) {
  const number = (name: string) => (query.get(name) ? Number(query.get(name)) : null);
  const q = query.get("q")?.toLowerCase().trim();
  const [maxPrice, minRating, maxEta] = [number("max_price"), number("min_rating"), number("max_eta")];
  const city = query.get("city") || account.profile.city;
  return restaurants
    .filter((it) => it.city === city)
    .filter((it) => !q || it.name.toLowerCase().includes(q) || dishes.some((dish) => dish.restaurant_id === it.id && dish.name.toLowerCase().includes(q)))
    .filter((it) => !query.get("cuisine") || it.cuisine === query.get("cuisine"))
    .filter((it) => query.get("veg") !== "true" || it.veg_dish_count / it.dish_count >= 0.8)
    .filter((it) => (!maxPrice || it.price_from <= maxPrice) && (!minRating || it.rating >= minRating) && (!maxEta || it.eta_minutes <= maxEta))
    .sort((a, b) => Number(b.is_open) - Number(a.is_open) || b.rating - a.rating);
}

function menu(account: Account, id: string) {
  const restaurant = findRestaurant(id);
  if (!restaurant) throw new Failure(404, "restaurant_not_found", "We couldn't find that restaurant.");
  return { restaurant, dishes: dishes.filter((dish) => dish.restaurant_id === id).map((dish) => toDish(dish, account.profile)) };
}

/** Group order routes also work for friends who have no account. */
function handleGroup(request: MockRequest, [code, action, dishId]: string[], body: Body): unknown {
  const { method, token, guestToken } = request;
  const account = accountFor(token);
  const who = [guestToken, account] as const;
  if (code && !action && method === "GET") return getGroup(code, ...who);
  if (code && action === "menu") return groupMenu(code, ...who);
  if (code && action === "join") return joinGroup(code, body);
  if (code && action === "items") {
    if (method === "POST") return changeGroupItem(code, ...who, { action: "add", dishId: String(body.dish_id), quantity: body.quantity });
    if (method === "PATCH") return changeGroupItem(code, ...who, { action: "set", dishId: dishId!, quantity: body.quantity });
    return changeGroupItem(code, ...who, { action: "remove", dishId: dishId! });
  }
  if (!account) throw new Failure(401, "signed_out", "Log in to continue.");
  if (code) return closeGroup(account, code);
  return createGroup(account, String(body.restaurant_id));
}

function handleSignedIn(request: MockRequest, account: Account, [area, id, action]: string[], body: Body): unknown {
  const { method, query, signal } = request;
  switch (area) {
    case "profile": return method === "PUT" ? saveProfile(account, body) : account.profile;
    case "restaurants": return id ? menu(account, id) : searchRestaurants(account, query);
    case "suggestions": return suggestions(account);
    case "attack-report": return attackReport();
    case "chat": {
      const message = String(body.message ?? "").trim().slice(0, 1000);
      if (!message) throw new Failure(422, "empty_message", "Type a message first.");
      return sseResponse(chatEvents(account, {
        conversationId: String(body.conversation_id), message, signal, shown: body.shown_preview as ShownPreview | undefined,
      }));
    }
    case "cart": {
      if (method === "POST") addToCart(account, String(body.dish_id), { quantity: body.quantity, replace: body.replace === true });
      if (method === "PATCH") setQuantity(account, action!, query.get("person_id"), body.quantity);
      if (method === "DELETE") removeLine(account, action!, query.get("person_id"));
      return toCart(account);
    }
    case "orders": {
      if (!id) return listOrders(account);
      if (id === "usual") return usualOrders(account);
      if (action === "cancel") return cancelOrder(account, id);
      if (action === "reorder") return reorder(account, id);
      if (action === "events") return findOrder(account, id) && sseResponse(orderEvents(account, id, signal));
      return toOrder(findOrder(account, id));
    }
  }
  throw new Failure(404, "not_found", "That address doesn't exist.");
}

function route(request: MockRequest): unknown {
  const [area, ...rest] = request.path.split("/").slice(2) as [string, ...string[]];
  const body = (request.body ? JSON.parse(request.body) : {}) as Body;
  if (area === "auth") {
    if (rest[0] === "signup") return signUp(body);
    if (rest[0] === "login") return logIn(body);
    if (request.token) store.sessions.delete(request.token);
    return { ok: true };
  }
  if (area === "groups") return handleGroup(request, rest, body);
  const account = accountFor(request.token);
  if (!account) throw new Failure(401, "signed_out", "Log in to continue.");
  return handleSignedIn(request, account, [area, ...rest], body);
}

export async function handleMock(request: MockRequest): Promise<Response> {
  ensureDemoAccount();
  await new Promise((resolve) => setTimeout(resolve, 120));
  try {
    const result = route(request);
    return result instanceof Response ? result : Response.json(result);
  } catch (error) {
    if (error instanceof Failure) return errorResponse(error.status, error.code, error.message);
    if (error instanceof SyntaxError) return errorResponse(400, "bad_json", "That request couldn't be read.");
    throw error;
  }
}
