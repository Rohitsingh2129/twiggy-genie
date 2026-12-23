import type { User } from "@/lib/types";
import { forward } from "./forward";
import { saveToken } from "./session";

/** Signs in, keeps the token in an httpOnly cookie and returns only the user. */
export async function authenticate(request: Request, path: string): Promise<Response> {
  const response = await forward(request, path);
  if (!response.ok) return response;
  const { token, user } = (await response.json()) as { token: string; user: User };
  await saveToken(token);
  return Response.json({ user });
}
