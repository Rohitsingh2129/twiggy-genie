import { isMock } from "./config";

/** One closed restaurant per city, for the demo menu. Null outside demo mode. */
export async function closedInDemo(): Promise<Record<string, string> | null> {
  if (!isMock()) return null;
  const { restaurants } = await import("./mock/data");
  return Object.fromEntries(restaurants.filter((it) => !it.is_open).map((it) => [it.city, it.name]));
}

export async function demoLogin(): Promise<{ email: string; password: string } | null> {
  if (!isMock()) return null;
  return (await import("./mock/router")).DEMO_LOGIN;
}
