import { parseSafely } from "@/lib/parse-safely";
import { backendUrl, isMock } from "./config";
import { errorResponse } from "./responses";
import { readGuestToken, readToken } from "./session";

/** Other sites must not be able to change anything using the user's cookie. */
function isCrossSite(request: Request): boolean {
  if (request.method === "GET") return false;
  const site = request.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  // Older browsers send only Origin.
  const origin = request.headers.get("origin");
  return origin !== null && (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host"));
}

/** Lets through JSON and event streams only, so a backend error page can never
 *  become a web page on our own address. */
async function relay(response: Response): Promise<Response> {
  const type = response.headers.get("content-type") ?? "";
  const headers = { "Content-Type": type, "Cache-Control": "no-store" };
  if (type.startsWith("text/event-stream")) return new Response(response.body, { status: response.status, headers });
  if (type.startsWith("application/json")) {
    return new Response(JSON.stringify(parseSafely(await response.text())), { status: response.status, headers });
  }
  return errorResponse(502, "bad_backend_reply", "Twiggy's server sent something we can't read. Try again in a moment.");
}

/** Sends one API call to the backend, or to the demo server when MOCK=1. */
export async function forward(request: Request, path: string): Promise<Response> {
  if (isCrossSite(request)) {
    return errorResponse(403, "cross_site", "This request came from another site.");
  }

  const token = await readToken();
  const groupCode = path.match(/^\/api\/groups\/([A-Za-z0-9]+)/)?.[1];
  const guestToken = groupCode ? await readGuestToken(groupCode) : null;
  const { search } = new URL(request.url);
  const body = request.method === "GET" ? undefined : await request.text();

  if (isMock()) {
    // Loaded only here, so real use never needs the demo data files.
    const { handleMock } = await import("./mock/router");
    return handleMock({
      method: request.method,
      path,
      query: new URLSearchParams(search),
      body,
      token,
      guestToken,
      signal: request.signal,
    });
  }

  const base = backendUrl();
  if (!base) {
    return errorResponse(503, "backend_not_configured", "Twiggy has no server to talk to. Set BACKEND_URL, or MOCK=1 for demo data.");
  }

  const headers = new Headers({ "Content-Type": "application/json" });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (guestToken) headers.set("X-Guest-Token", guestToken);

  try {
    const response = await fetch(`${base}${path}${search}`, {
      method: request.method,
      headers,
      body: body || undefined,
      signal: request.signal,
      cache: "no-store",
      redirect: "manual",
    });
    return await relay(response); // Backend cookies and other headers stay here.
  } catch {
    return errorResponse(502, "backend_unreachable", "Twiggy's server isn't answering. Try again in a moment.");
  }
}
