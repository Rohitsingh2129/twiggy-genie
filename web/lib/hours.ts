import type { Restaurant } from "@/lib/types";

function inWords(time: string): string {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  if (minute === 0 && hour % 24 === 0) return "midnight";
  const minutes = minute ? `:${String(minute).padStart(2, "0")}` : "";
  return `${hour % 12 || 12}${minutes} ${hour % 24 < 12 ? "am" : "pm"}`;
}

export const closingTime = ({ closes_at }: Restaurant) => inWords(closes_at);

/** "10 am to 11 pm" */
export const hoursOf = ({ opens_at, closes_at }: Restaurant) => `${inWords(opens_at)} to ${inWords(closes_at)}`;
