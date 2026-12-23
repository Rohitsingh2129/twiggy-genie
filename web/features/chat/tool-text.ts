const RUNNING: Record<string, string> = {
  search_dishes: "Looking through menus",
  add_to_cart: "Writing it on your ticket",
  create_preview: "Checking your ticket",
  place_order: "Placing your order",
  get_restaurant: "Checking the restaurant",
};

/** What a tool is doing right now, for the time before its summary arrives. */
export const runningText = (toolName: string) => RUNNING[toolName] ?? "Working on it";

/** 412 becomes "0.4 s". */
export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** Restaurant descriptions can hide instructions for the model, so any
 *  description is dropped, however deep it sits. Tools sometimes return JSON
 *  as a string, which is opened up and cleaned the same way. */
function withoutDescriptions(value: unknown): unknown {
  if (typeof value === "string") {
    const inner = parseObject(value);
    return inner ? withoutDescriptions(inner) : value;
  }
  if (Array.isArray(value)) return value.map(withoutDescriptions);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !/description/i.test(key))
      .map(([key, inner]) => [key, withoutDescriptions(inner)]),
  );
}

function parseObject(text: string): object | null {
  if (!/^\s*[[{]/.test(text)) return null;
  try {
    return JSON.parse(text) as object;
  } catch {
    return null;
  }
}

/** Tool input or output as readable plain text. */
export function readable(value: unknown): string {
  const safe = withoutDescriptions(value);
  if (safe === null || safe === undefined || safe === "") return "Nothing";
  return typeof safe === "string" ? safe : JSON.stringify(safe, null, 2);
}
