import type { Allergen, Diet, OrderStatus, VegType } from "./types";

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

const timeFormat = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });
const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const clockTime = (iso: string) => timeFormat.format(new Date(iso));
export const dayAndTime = (iso: string) => dateFormat.format(new Date(iso));

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
