import type {
  ApiError, AttackReport, Cart, Dish, GroupMember, GroupOrder, Menu, Order, PlaceResult, Preview, Profile,
  ReorderResult, Restaurant, ShownPreview, Suggestion, User, UsualOrder,
} from "./types";

/** A failed call. `message` is always safe to show to the user. */
export class RequestError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export const messageOf = (error: unknown) =>
  error instanceof RequestError ? error.message : "Something went wrong. Try again.";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

async function send(method: Method, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      signal,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new RequestError(0, "network", "We couldn't reach Twiggy. Check your connection and try again.");
  }
  if (response.ok) return response;

  const problem = (await response.json().catch(() => null)) as ApiError | null;
  // A full page load, so nothing from the old session stays in memory.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  if (problem?.code === "signed_out") window.location.assign("/login?expired=1");
  throw new RequestError(response.status, problem?.code ?? "unknown", problem?.message ?? "Something went wrong. Try again.");
}

async function call<T>(method: Method, path: string, body?: unknown): Promise<T> {
  return (await send(method, path, body)).json() as Promise<T>;
}

const id = encodeURIComponent;
const personQuery = (personId?: string | null) => (personId ? `?person_id=${id(personId)}` : "");

export interface RestaurantFilters {
  q?: string;
  city?: string;
  cuisine?: string;
  veg?: boolean;
  jain?: boolean;
  max_price?: number;
  max_spice?: number;
  min_rating?: number;
  max_eta?: number;
  open_now?: boolean;
}

export interface DishFilters {
  q?: string;
  cuisine?: string;
  veg?: boolean;
  jain?: boolean;
  max_price?: number;
  min_spice?: number;
  max_spice?: number;
  /** Of the dish itself. */
  min_rating?: number;
  max_eta?: number;
  sort_by?: "best" | "rating" | "price" | "eta";
  /** 1 to 100. The server's default is 20. */
  limit?: number;
}

/** Leaves out empty and false values, but keeps 0. */
function toQuery(filters: RestaurantFilters | DishFilters): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) if (value || value === 0) query.set(name, String(value));
  return query.size ? `?${query}` : "";
}

export const api = {
  signUp: (body: { name: string; email: string; password: string }) => call<{ user: User }>("POST", "/api/auth/signup", body),
  logIn: (body: { email: string; password: string }) => call<{ user: User }>("POST", "/api/auth/login", body),
  logOut: () => call<{ ok: true }>("POST", "/api/auth/logout"),
  getProfile: () => call<Profile>("GET", "/api/profile"),
  saveProfile: (profile: Profile) => call<Profile>("PUT", "/api/profile", profile),

  findRestaurants: (filters: RestaurantFilters) => call<Restaurant[]>("GET", `/api/restaurants${toQuery(filters)}`),
  /** Only dishes this user can order right now. */
  findDishes: (filters: DishFilters) => call<Dish[]>("GET", `/api/dishes${toQuery(filters)}`),
  getMenu: (restaurantId: string) => call<Menu>("GET", `/api/restaurants/${id(restaurantId)}/menu`),

  getCart: () => call<Cart>("GET", "/api/cart"),
  addItem: (dish_id: string, quantity: number, replace = false) => call<Cart>("POST", "/api/cart/items", { dish_id, quantity, replace }),
  setQuantity: (dishId: string, quantity: number, personId?: string | null) => call<Cart>("PATCH", `/api/cart/items/${id(dishId)}${personQuery(personId)}`, { quantity }),
  removeItem: (dishId: string, personId?: string | null) => call<Cart>("DELETE", `/api/cart/items/${id(dishId)}${personQuery(personId)}`),

  previewCheckout: () => call<Preview>("POST", "/api/checkout/preview"),
  placeCheckout: (confirmation_id: string) => call<PlaceResult>("POST", "/api/checkout/place", { confirmation_id }),

  getOrders: () => call<Order[]>("GET", "/api/orders"),
  getOrder: (orderId: string) => call<Order>("GET", `/api/orders/${id(orderId)}`),
  cancelOrder: (orderId: string) => call<Order>("POST", `/api/orders/${id(orderId)}/cancel`),

  /** These two return streams. Read them with readEvents(). */
  chat: (body: { conversation_id: string; message: string; shown_preview?: ShownPreview }, signal: AbortSignal) => send("POST", "/api/chat", body, signal),
  orderEvents: (orderId: string, signal: AbortSignal) => send("GET", `/api/orders/${id(orderId)}/events`, undefined, signal),

  // Later features
  getUsual: () => call<UsualOrder[]>("GET", "/api/orders/usual"),
  reorder: (orderId: string) => call<ReorderResult>("POST", `/api/orders/${id(orderId)}/reorder`),
  getSuggestions: () => call<Suggestion[]>("GET", "/api/suggestions"),
  getAttackReport: () => call<AttackReport>("GET", "/api/attack-report"),
  createGroup: (restaurant_id: string) => call<GroupOrder>("POST", "/api/groups", { restaurant_id }),
  getGroup: (code: string) => call<GroupOrder>("GET", `/api/groups/${id(code)}`),
  getGroupMenu: (code: string) => call<Menu>("GET", `/api/groups/${id(code)}/menu`),
  joinGroup: (code: string, body: Pick<GroupMember, "name" | "diet" | "allergens">) => call<GroupOrder>("POST", `/api/groups/${id(code)}/join`, body),
  addGroupItem: (code: string, dish_id: string, quantity: number) => call<GroupOrder>("POST", `/api/groups/${id(code)}/items`, { dish_id, quantity }),
  setGroupQuantity: (code: string, dishId: string, quantity: number) => call<GroupOrder>("PATCH", `/api/groups/${id(code)}/items/${id(dishId)}`, { quantity }),
  removeGroupItem: (code: string, dishId: string) => call<GroupOrder>("DELETE", `/api/groups/${id(code)}/items/${id(dishId)}`),
  closeGroup: (code: string) => call<Cart>("DELETE", `/api/groups/${id(code)}`),
};
