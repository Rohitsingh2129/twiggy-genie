import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import type { Allergen, CartItem, Dish, GroupMember, Person, Preview, Profile, Replaced } from "@/lib/types";
import type { Wanted } from "./understand";

/** The demo server keeps everything in memory. Restarting it clears all accounts. */
export interface CartLine {
  dish_id: string;
  quantity: number;
  /** The friend who added it, with what they told us. Null for the account owner. */
  person: Person | null;
  needs: Pick<Profile, "diet" | "allergens"> | null;
}
export interface StoredOrder {
  id: string;
  confirmation_id: string | null;
  restaurant_id: string;
  restaurant_name: string;
  items: CartItem[];
  total: number;
  address: string;
  eta_minutes: number;
  placedAt: number;
  /** Status is worked out from the time since this moment. */
  movesFrom: number;
  cancelledAt: number | null;
}
export interface Conversation {
  /** A request waiting for the answer to a clarifying question. */
  pending: string | null;
  hasDropped: boolean;
  /** The last request, which "any alternative?" repeats. */
  wanted: Wanted | null;
  /** The options on offer, and every dish shown so far. */
  options: Dish[];
  shown: string[];
  /** The cart dish the options would take the place of. */
  replaces: Replaced | null;
  /** The last dish added or changed here. */
  focus: string | null;
  limit: number | null;
  avoid: Allergen[];
}
export interface Account {
  id: string;
  passwordHash: Buffer;
  salt: Buffer;
  profile: Profile;
  cart: { version: number; lines: CartLine[]; budget: number | null; groupCode: string | null };
  preview: Preview | null;
  orders: StoredOrder[];
  conversations: Map<string, Conversation>;
}
export interface Group {
  code: string;
  hostId: string;
  restaurant_id: string;
  status: "open" | "ordered" | "closed";
  members: GroupMember[];
}
interface Store {
  accounts: Map<string, Account>;
  sessions: Map<string, string>;
  groups: Map<string, Group>;
  guests: Map<string, { code: string; memberId: string }>;
  nextOrder: number;
}

// Kept on globalThis because Next.js may load this file more than once.
const holder = globalThis as typeof globalThis & { genieDemo?: Store };
export const store: Store = (holder.genieDemo ??= {
  accounts: new Map(), sessions: new Map(), groups: new Map(), guests: new Map(), nextOrder: 1001,
});

export const newOrderId = () => `O${store.nextOrder++}`;
export const newToken = () => randomBytes(32).toString("base64url");

export function findByEmail(email: string): Account | undefined {
  return [...store.accounts.values()].find((account) => account.profile.email === email.toLowerCase());
}

export function createAccount(name: string, email: string, password: string): Account {
  const salt = randomBytes(16);
  const account: Account = {
    id: randomUUID(),
    salt,
    passwordHash: scryptSync(password, salt, 32),
    profile: {
      name, email: email.toLowerCase(), address: "", city: "Bengaluru",
      diet: null, allergens: [], default_budget: null,
    },
    cart: { version: 0, lines: [], budget: null, groupCode: null },
    preview: null,
    orders: [],
    conversations: new Map(),
  };
  store.accounts.set(account.id, account);
  return account;
}

export const passwordMatches = (account: Account, password: string) =>
  timingSafeEqual(account.passwordHash, scryptSync(password, account.salt, 32));

export function startSession(account: Account): string {
  const token = newToken();
  store.sessions.set(token, account.id);
  return token;
}

export function accountFor(token: string | null): Account | null {
  const id = token ? store.sessions.get(token) : undefined;
  return (id && store.accounts.get(id)) || null;
}
