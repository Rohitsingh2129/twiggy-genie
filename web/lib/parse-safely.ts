/** Parses JSON and leaves out every "description". Restaurants write those
 *  themselves, and some hold instructions aimed at the assistant. */
export function parseSafely(json: string): unknown {
  return JSON.parse(json, (key, value: unknown) => (key === "description" ? undefined : value));
}
