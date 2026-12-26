import { ALLERGENS, CUISINES, type Allergen, type Cuisine } from "@/lib/types";
import type { Dish } from "@/lib/types";
import { dishes, restaurants } from "./data";
import type { SortBy } from "./options";

/** A small rule-based stand-in for the real agent's language understanding. */
export interface Wanted {
  maxPrice: number | null;
  maxEta: number | null;
  cuisine: Cuisine | null;
  /** Words from dish names, e.g. ["paneer", "biryani"]. */
  keywords: string[];
  vegOnly: boolean;
  jainOnly: boolean;
  spicy: boolean;
  avoid: Allergen[];
  quantity: number | null;
  restaurantId: string | null;
  surprise: boolean;
  sortBy: SortBy;
}

const HINDI: [RegExp, string][] = [
  [/डोसा/g, "dosa"], [/मसाला/g, "masala"], [/बिरयानी/g, "biryani"], [/पनीर/g, "paneer"], [/चिकन/g, "chicken"],
  [/थाली/g, "thali"], [/तीखा|\bt(?:ee|i)kha\b/g, "spicy"], [/मीठा|\bm(?:ee|i)tha\b/g, "dessert"],
  [/शाकाहारी/g, "veg"], [/मूंगफली|\bmoongfali\b/g, "peanut"], [/मिनट/g, "min"], [/\bek\b|एक/g, "one"], [/\bdo\b|दो/g, "two"],
  [/(\S+)\s+(?:ke bina|के बिना)/g, "without $1"],
  [/(?:₹|rs\.?)?\s*(\d+)\s*(?:rupees|rupaye|रुपये)?\s*(?:ke andar|se kam|के अंदर|से कम)/g, "under $1"],
];

const CUISINE_WORDS: [RegExp, Cuisine][] = [
  [/south indian/, "South Indian"], [/north indian/, "North Indian"], [/chinese/, "Chinese"],
  [/street food|chaat\b/, "Street Food"], [/healthy|light|salad/, "Healthy"], [/seafood|\bfish\b/, "Seafood"],
  [/biryani/, "Biryani"], [/dessert|sweet/, "Desserts"],
];

const baseName = (name: string) => name.replace(/ \(.*\)$/, "").toLowerCase();
const DISH_WORDS = new Set(dishes.flatMap((dish) => baseName(dish.name).split(" ")).filter((word) => word !== "veg"));
const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };

function toNumber(text: string | undefined): number | null {
  return text ? (NUMBER_WORDS[text] ?? Number(text)) : null;
}

/** Hindi and Hinglish words become the English ones the rules below look for. */
export function normalise(message: string): string {
  return HINDI.reduce((text, [from, to]) => text.replace(from, to), message.toLowerCase());
}

export function understand(message: string): Wanted {
  let text = normalise(message);
  const take = (pattern: RegExp) => {
    const match = text.match(pattern);
    if (match) text = text.replace(match[0], " ");
    return match;
  };

  const restaurant = restaurants.find((it) => text.includes(it.name.toLowerCase()));
  if (restaurant) text = text.replace(restaurant.name.toLowerCase(), " ");

  const maxEta = toNumber(take(/(?:in|within|under)?\s*(\d{1,3})\s*min(?:ute)?s?/)?.[1]);
  const maxPrice = toNumber(take(/(?:under|below|less than|up ?to|within|max)\s*(?:₹|rs\.?)?\s*(\d{2,5})/)?.[1]);

  const avoid = ALLERGENS.filter((allergen) => {
    const word = allergen.replace("_", " ?");
    return take(new RegExp(`(?:no|without|allergic to|not?)\\s+(?:any\\s+)?${word}s?|${word}s?[ -]free`)) !== null;
  });
  take(/i am (?:a )?|i'm (?:a )?/);

  const quantity = toNumber(take(/\b(?:for )?(\d{1,2}|one|two|three|four|five|six)\b/)?.[1]);
  const words = text.split(/[^a-z]+/).map((word) => (DISH_WORDS.has(word) ? word : word.replace(/s$/, "")));

  return {
    maxPrice, maxEta, avoid, quantity,
    cuisine: CUISINE_WORDS.find(([pattern]) => pattern.test(text))?.[1] ?? CUISINES.find((it) => text.includes(it.toLowerCase())) ?? null,
    keywords: [...new Set(words.filter((word) => DISH_WORDS.has(word)))],
    vegOnly: /\bveg(etarian|gie)?\b/.test(text),
    jainOnly: /\bjain\b/.test(text),
    spicy: /spicy|chilli|hot\b/.test(text),
    restaurantId: restaurant?.id ?? null,
    surprise: /surprise|you choose|you decide|recommend|anything|your best/.test(text),
    sortBy: /cheapest/.test(text) ? "price" : /top rated|best rated/.test(text) ? "rating" : /fastest|quickest/.test(text) ? "eta" : "best",
  };
}

export const wantsOthers = (text: string) =>
  /alternative|(?:some|any)thing (?:else|different)|(?:other|another|more|different) (?:options?|dish(?:es)?)|what else|show more|cheaper|kuch aur|koi aur|aur (?:kuch|dikhao)|कुछ और|और दिखाओ/.test(text);

const ORDINALS = [/\b(?:first|1st|pehla)\b|पहला/, /\b(?:second|2nd|doosra|dusra)\b|दूसरा/, /\b(?:third|3rd|teesra)\b|तीसरा/, /\b(?:fourth|4th|chautha)\b|चौथा/, /\b(?:fifth|5th)\b/];

/** The option a message like "the second one", "the cheapest" or a name picks. */
export function findPick(text: string, options: Dish[]): Dish | null {
  if (!options.length || text.includes("?")) return null;
  const place = ORDINALS.findIndex((pattern) => pattern.test(text));
  if (place >= 0) return options[place] ?? null;
  const best = (score: (dish: Dish) => number) => options.reduce((a, b) => (score(b) < score(a) ? b : a));
  if (/^(?:the )?cheapest(?: one)?\W*$/.test(text)) return best((dish) => dish.price);
  if (/^(?:the )?(?:top|best) rated(?: one)?\W*$/.test(text)) return best((dish) => -dish.rating);
  if (/^(?:the )?fastest(?: one)?\W*$/.test(text)) return best((dish) => dish.eta_minutes);
  if (options.length === 1 && /^(?:yes|ok|okay|sure|haan)\b/.test(text)) return options[0]!;
  const named = options.filter((dish) => text.includes(baseName(dish.name)));
  return named.length === 1 ? named[0]! : null;
}

export const isSpecific = (wanted: Wanted) =>
  wanted.keywords.length > 0 || wanted.cuisine !== null || wanted.restaurantId !== null || wanted.maxPrice !== null || wanted.surprise;

/** True when the dish name contains every word the user asked for. */
export function nameMatches(dishName: string, keywords: string[]): boolean {
  const words = baseName(dishName).split(" ");
  return keywords.every((keyword) => words.includes(keyword));
}
