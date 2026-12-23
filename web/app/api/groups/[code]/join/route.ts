import type { GroupOrder } from "@/lib/types";
import { errorResponse } from "@/lib/server/responses";
import { forward } from "@/lib/server/forward";
import { saveGuestToken } from "@/lib/server/session";

/** Joining returns a guest token, which stays in an httpOnly cookie. */
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[A-Za-z0-9]+$/.test(code)) return errorResponse(404, "not_found", "That group order doesn't exist.");
  const response = await forward(request, `/api/groups/${code}/join`);
  if (!response.ok) return response;
  const { guest_token, group } = (await response.json()) as { guest_token: string; group: GroupOrder };
  await saveGuestToken(code, guest_token);
  return Response.json(group);
}
