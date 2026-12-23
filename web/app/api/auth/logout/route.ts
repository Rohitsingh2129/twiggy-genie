import { forward } from "@/lib/server/forward";
import { clearToken } from "@/lib/server/session";

/** Always clears the cookie, even if the backend cannot be reached. */
export async function POST(request: Request) {
  const response = await forward(request, "/api/auth/logout");
  if (response.status === 403) return response;
  await clearToken();
  return Response.json({ ok: true });
}
