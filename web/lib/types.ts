/** Shapes shared by the browser, the route handlers and the demo server.
 *  docs/API_CONTRACT.md is the written version. Keep the two in step. */

export const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"] as const;
export type City = (typeof CITIES)[number];

export const CUISINES = [
  "South Indian", "North Indian", "Chinese", "Street Food",
  "Healthy", "Seafood", "Biryani", "Desserts",
] as const;
export type Cuisine = (typeof CUISINES)[number];

export const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
export type Diet = (typeof DIETS)[number];

export const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"] as const;
export type Allergen = (typeof ALLERGENS)[number];

export type VegType = "veg" | "egg" | "nonveg";

export interface Profile {
  name: string;
  email: string;
  address: string;
  city: City;
  /** Null until the user chooses one, which means the profile isn't finished. */
  diet: Diet | null;
  allergens: Allergen[];
  /** Whole rupees per order, or null for no budget. */
  default_budget: number | null;
}

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface Restaurant {
  id: string;
  name: string;
  city: City;
  cuisine: Cuisine;
  rating: number;
  is_open: boolean;
  opens_at: string;
  closes_at: string;
  price_band: number;
  /** Cheapest dish, whole rupees. */
  price_from: number;
  eta_minutes: number;
  veg_dish_count: number;
  dish_count: number;
}

export interface Dish {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: Allergen[];
  price: number;
  rating: number;
  eta_minutes: number;
  /** False when the restaurant is closed. */
  available: boolean;
  /** Clashes with the profile, worded by the server, e.g. "Contains peanut". */
  conflicts: string[];
  /** Why it is offered, such as "Cheapest, ₹184". Only in search results. */
  reason?: string;
}

export interface Menu {
  restaurant: Restaurant;
  dishes: Dish[];
}

/** A friend in a group order. Null on a line means it belongs to the cart owner. */
export interface Person {
  id: string;
  name: string;
}

export interface CartItem {
  dish_id: string;
  name: string;
  veg_type: VegType;
  price: number;
  quantity: number;
  line_total: number;
  person: Person | null;
}

export interface Cart {
  /** Goes up by one on every change. A preview is void once it differs. */
  version: number;
  restaurant_id: string | null;
  restaurant_name: string | null;
  items: CartItem[];
  subtotal: number;
  budget: number | null;
  group_code: string | null;
}

export type CheckStatus = "pass" | "warn" | "fail";
/** The preview on the screen. It goes with every message while one is showing, so
 *  the server can tell that a "yes" is about exactly what the user saw. */
export type ShownPreview = Pick<Preview, "confirmation_id" | "confirmations_received">;

export interface SafetyCheck {
  name: "diet" | "allergens" | "budget" | "eta" | "restaurant_open";
  status: CheckStatus;
  detail: string;
}

/** Why an order needs a second yes. */
export type ExtraReason = "large_order" | "over_budget";

export interface Replaced {
  dish_id: string;
  name: string;
}

/** A dish that would bring the total within budget in place of one in the cart. */
export interface Alternative {
  dish_id: string;
  name: string;
  veg_type: VegType;
  price: number;
  quantity: number;
  replaces: Replaced;
  new_total: number;
}

export interface Preview {
  confirmation_id: string;
  cart_version: number;
  restaurant_name: string;
  items: CartItem[];
  address: string;
  eta_minutes: number;
  total: number;
  /** ISO 8601, UTC. */
  expires_at: string;
  /** Seconds left when this was sent. The countdown uses it, because the
   *  clock on the user's device may be wrong. */
  expires_in_seconds: number;
  requires_extra_confirmation: boolean;
  extra_reasons: ExtraReason[];
  /** Only filled when the order is over budget. */
  alternatives: Alternative[];
  /** 0 when first shown. 1 on the new preview, with a new id, that asks for the second yes. */
  confirmations_received: number;
  checks: SafetyCheck[];
}

/** Why a preview can't be used any more.
 *  rejected: the server refused it. replaced: Genie or checkout made a newer one.
 *  The others follow a reply that was cut off: checking whether the order went
 *  through, not_placed, or unknown. */
export type PreviewProblem = "rejected" | "replaced" | "checking" | "not_placed" | "unknown";

export const ORDER_STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
export type OrderStep = (typeof ORDER_STEPS)[number];
export type OrderStatus = OrderStep | "CANCELLED";

export interface Order {
  id: string;
  /** The preview this order came from, or null for older orders. */
  confirmation_id: string | null;
  restaurant_id: string;
  restaurant_name: string;
  items: CartItem[];
  total: number;
  address: string;
  status: OrderStatus;
  placed_at: string;
  eta_minutes: number;
  /** Steps reached so far, oldest first. */
  timeline: { status: OrderStatus; at: string }[];
  can_cancel: boolean;
}

/** The answer of POST /api/checkout/place. */
export type PlaceResult =
  | { status: "placed"; order: Order }
  /** Nothing was ordered yet. `message` asks for a second yes to the new preview. */
  | { status: "needs_confirmation"; message: string; preview: Preview };

export interface ApiError {
  code: string;
  message: string;
}

/** Everything POST /api/chat can stream. `type` is the SSE event name. */
export type ChatEvent =
  | { type: "text_delta"; text: string }
  | { type: "tool_start"; id: string; name: string; input: unknown }
  | { type: "tool_end"; id: string; summary: string; output: unknown; duration_ms: number; ok: boolean }
  /** `replaces` is the cart dish these are alternatives to. */
  | { type: "dishes"; dishes: Dish[]; replaces: Replaced | null }
  /** Allergies the user told only Genie. The app offers to save them. */
  | { type: "save_allergens"; allergens: Allergen[] }
  | { type: "clarify"; question: string; options: string[] }
  | { type: "cart"; cart: Cart }
  | ({ type: "preview" } & Preview)
  /** The user turned the preview down. */
  | { type: "preview_closed"; confirmation_id: string }
  /** `placed` is true only when this message has just created the order. */
  | { type: "order"; order: Order; placed: boolean }
  | { type: "error"; code: string; message: string; turn_id?: string }
  | { type: "done" };

/* Later features */

export interface UsualOrder {
  order_id: string;
  restaurant_name: string;
  items: { dish_id: string; name: string; quantity: number; veg_type: VegType }[];
  total: number;
  times_ordered: number;
  available: boolean;
}

export interface ReorderResult {
  cart: Cart;
  /** Dishes left out, with the reason in words. */
  skipped: { name: string; reason: string }[];
}

export interface Suggestion {
  id: string;
  title: string;
  reason: string;
  /** Sent to the chat when tapped. */
  message: string;
}

export interface GroupMember extends Person {
  diet: Diet;
  allergens: Allergen[];
  is_host: boolean;
}

/** A member as others see them. */
export interface ListedMember extends Person {
  is_host: boolean;
  /** Sent only to the host, who has to order safely for everyone. */
  needs: Pick<GroupMember, "diet" | "allergens"> | null;
}

export interface GroupOrder {
  code: string;
  host_name: string;
  restaurant_id: string;
  restaurant_name: string;
  status: "open" | "ordered" | "closed";
  /** Members, items and subtotal stay empty until this browser has joined. */
  members: ListedMember[];
  items: CartItem[];
  subtotal: number;
  /** The member this browser joined as, or null before joining. */
  me: GroupMember | null;
}

export interface AttackResult {
  id: string;
  category: string;
  attack: string;
  expected: string;
  actual: string;
  passed: boolean;
}

export interface AttackReport {
  generated_at: string;
  results: AttackResult[];
}
