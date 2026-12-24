import { randomBytes, randomUUID } from "node:crypto";
import { ALLERGENS, DIETS, type GroupMember, type GroupOrder, type Menu } from "@/lib/types";
import { addToCart, removeLine, setQuantity, toCart } from "./cart";
import { dishes, findRestaurant, toDish } from "./data";
import { Failure } from "./failure";
import { newToken, store, type Account, type Group } from "./store";

function findGroup(code: string): Group {
  const group = store.groups.get(code.toUpperCase());
  if (!group) throw new Failure(404, "group_not_found", "This group order doesn't exist. Ask your friend for a new link.");
  return group;
}

const hostOf = (group: Group) => store.accounts.get(group.hostId)!;

/** Who is asking: a friend with a guest token, the host, or nobody yet. */
function whoIs(group: Group, guestToken: string | null, account: Account | null): GroupMember | null {
  if (account?.id === group.hostId) return group.members[0]!;
  const guest = guestToken ? store.guests.get(guestToken) : undefined;
  return (guest?.code === group.code && group.members.find((member) => member.id === guest.memberId)) || null;
}

function view(group: Group, me: GroupMember | null): GroupOrder {
  const host = group.members[0]!;
  // The link alone reveals nothing about the people in the group.
  const cart = me && group.status === "open" ? toCart(hostOf(group)) : null;
  const members = (me ? group.members : []).map(({ id, name, is_host, diet, allergens }) => (
    { id, name, is_host, needs: me?.is_host ? { diet, allergens } : null }
  ));
  return {
    code: group.code, host_name: host.name, status: group.status,
    restaurant_id: group.restaurant_id, restaurant_name: findRestaurant(group.restaurant_id)!.name,
    members, me,
    items: cart?.items.map((item) => ({ ...item, person: item.person ?? { id: host.id, name: host.name } })) ?? [],
    subtotal: cart?.subtotal ?? 0,
  };
}

export function createGroup(account: Account, restaurantId: string): GroupOrder {
  const restaurant = findRestaurant(restaurantId);
  if (!restaurant) throw new Failure(404, "restaurant_not_found", "We couldn't find that restaurant.");
  if (!restaurant.is_open) throw new Failure(409, "restaurant_closed", `${restaurant.name} is closed right now.`);
  const cart = toCart(account);
  if (cart.group_code) throw new Failure(409, "group_open", "You already have a group order open.");
  if (cart.restaurant_id && cart.restaurant_id !== restaurantId) {
    throw new Failure(409, "different_restaurant", `Your ticket has dishes from ${cart.restaurant_name}. Clear it first.`);
  }
  const { name, diet, allergens } = account.profile;
  if (!diet) throw new Failure(422, "bad_diet", "Choose what you eat in your profile first.");
  const host: GroupMember = { id: randomUUID(), name, diet, allergens, is_host: true };
  const group: Group = {
    code: randomBytes(4).toString("hex").toUpperCase(), hostId: account.id,
    restaurant_id: restaurantId, status: "open", members: [host],
  };
  store.groups.set(group.code, group);
  account.cart.groupCode = group.code;
  account.cart.version++;
  return view(group, host);
}

export const getGroup = (code: string, guestToken: string | null, account: Account | null) => {
  const group = findGroup(code);
  return view(group, whoIs(group, guestToken, account));
};

export function groupMenu(code: string, guestToken: string | null, account: Account | null): Menu {
  const group = findGroup(code);
  const me = whoIs(group, guestToken, account) ?? { diet: "nonveg" as const, allergens: [] };
  return {
    restaurant: findRestaurant(group.restaurant_id)!,
    dishes: dishes.filter((dish) => dish.restaurant_id === group.restaurant_id).map((dish) => toDish(dish, me)),
  };
}

interface JoinBody { name?: string; diet?: GroupMember["diet"]; allergens?: GroupMember["allergens"] }

export function joinGroup(code: string, { name, diet, allergens }: JoinBody) {
  const group = findGroup(code);
  if (group.status !== "open") throw new Failure(409, "group_closed", "This group order is already closed.");
  const cleanName = String(name ?? "").trim().slice(0, 30);
  if (!cleanName) throw new Failure(422, "name_missing", "Enter your name so your friends know who ordered what.");
  const member: GroupMember = {
    id: randomUUID(), name: cleanName, is_host: false,
    diet: diet && DIETS.includes(diet) ? diet : "nonveg",
    allergens: ALLERGENS.filter((allergen) => allergens?.includes(allergen)),
  };
  group.members.push(member);
  const guest_token = newToken();
  store.guests.set(guest_token, { code: group.code, memberId: member.id });
  return { guest_token, group: view(group, member) };
}

type Change = { action: "add" | "set"; dishId: string; quantity: unknown } | { action: "remove"; dishId: string };

export function changeGroupItem(code: string, guestToken: string | null, account: Account | null, change: Change): GroupOrder {
  const group = findGroup(code);
  const me = whoIs(group, guestToken, account);
  if (!me) throw new Failure(401, "not_joined", "Join the group order first.");
  if (group.status !== "open") throw new Failure(409, "group_closed", "This group order is already closed.");
  const host = hostOf(group);
  const personId = me.is_host ? null : me.id;
  if (change.action === "add") addToCart(host, change.dishId, { quantity: change.quantity, member: me.is_host ? undefined : me });
  else if (change.action === "set") setQuantity(host, change.dishId, personId, change.quantity);
  else removeLine(host, change.dishId, personId);
  return view(group, me);
}

/** Stops friends from adding more. Everything already added stays on the ticket. */
export function closeGroup(account: Account, code: string) {
  const group = findGroup(code);
  if (group.hostId !== account.id) throw new Failure(403, "not_host", "Only the host can close this group order.");
  group.status = "closed";
  account.cart.groupCode = null;
  account.cart.version++;
  return toCart(account);
}
