import type { Allergen, Cart, Diet, ExtraReason, OrderStatus, Preview, VegType } from "./types";

const rupeeFormat = new Intl.NumberFormat("en-IN");

/** 2340 becomes "₹2,340". */
export const rupees = (amount: number) => `₹${rupeeFormat.format(amount)}`;

export const ALLERGEN_LABEL: Record<Allergen, string> = {
  dairy: "Dairy", gluten: "Gluten", soy: "Soy", peanut: "Peanut",
  tree_nut: "Tree nuts", egg: "Egg", shellfish: "Shellfish",
};
export const DIET_LABEL: Record<Diet, string> = {
  veg: "Vegetarian", jain: "Jain", eggetarian: "Eggetarian", nonveg: "Non-vegetarian",
};
export const VEG_LABEL: Record<VegType, string> = { veg: "Veg", egg: "Egg", nonveg: "Non-veg" };
export const STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: "Placed", ACCEPTED: "Accepted", PREPARING: "Preparing",
  OUT_FOR_DELIVERY: "Out for delivery", DELIVERED: "Delivered", CANCELLED: "Cancelled",
};

/** "Contains dairy, gluten", or that nothing is listed. Never "allergen free". */
export const allergensInWords = (allergens: Allergen[]) =>
  allergens.length ? `Contains ${allergens.map((it) => (ALLERGEN_LABEL[it] ?? it).toLowerCase()).join(", ")}` : "No listed allergens";

const REASON: Record<ExtraReason, string> = { large_order: "above ₹2,000", over_budget: "over your budget" };
type NeedsYes = Pick<Preview, "extra_reasons" | "total">;

/** "above ₹2,000 and over your budget" */
export const extraReasons = ({ extra_reasons }: Pick<NeedsYes, "extra_reasons">) => extra_reasons.map((reason) => REASON[reason]).join(" and ");

/** The question for the second yes, in the server's own words. */
export const askAgain = (preview: NeedsYes) =>
  `This order is ${extraReasons(preview)}. Please confirm the exact total again: ${rupees(preview.total)}.`;

/** "3 dishes, ₹540" */
export function cartInWords({ items, subtotal }: Cart): string {
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  return `${plural(count, "dish", "dishes")}, ${rupees(subtotal)}`;
}

const timeFormat = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });
const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const clockTime = (iso: string) => timeFormat.format(new Date(iso));
export const dayAndTime = (iso: string) => dateFormat.format(new Date(iso));

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
