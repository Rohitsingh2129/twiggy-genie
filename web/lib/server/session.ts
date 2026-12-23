import { cookies } from "next/headers";

const SESSION = "genie_session";
/** One cookie per group, so a friend can be in several at once. */
const guestCookie = (code: string) => `genie_guest_${code.toUpperCase()}`;

// Browsers accept Secure cookies on http://localhost, so this works in development.
const options = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;
const ONE_WEEK = 60 * 60 * 24 * 7;

/** The signed-in user's bearer token. */
export async function readToken(): Promise<string | null> {
  return (await cookies()).get(SESSION)?.value ?? null;
}

export async function saveToken(token: string): Promise<void> {
  (await cookies()).set(SESSION, token, { ...options, maxAge: ONE_WEEK });
}

export async function clearToken(): Promise<void> {
  (await cookies()).delete({ name: SESSION, ...options });
}

/** Token for a friend who joined a group order without an account. */
export async function readGuestToken(code: string): Promise<string | null> {
  return (await cookies()).get(guestCookie(code))?.value ?? null;
}

export async function saveGuestToken(code: string, token: string): Promise<void> {
  (await cookies()).set(guestCookie(code), token, { ...options, maxAge: ONE_WEEK });
}
