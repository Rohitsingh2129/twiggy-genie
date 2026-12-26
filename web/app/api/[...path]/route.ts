import { errorResponse } from "@/lib/server/responses";
import { forward } from "@/lib/server/forward";

/** Every call the browser may make. Anything else is a 404 and never reaches
 *  the backend. Sign in, sign up, log out and group join have their own files
 *  because they also set cookies. */
const ID = "[A-Za-z0-9_-]+";
const ALLOWED = [
  "(GET|PUT) /api/profile",
  "GET /api/restaurants",
  `GET /api/restaurants/${ID}/menu`,
  "GET /api/dishes",
  "GET /api/cart",
  "POST /api/cart/items",
  `(PATCH|DELETE) /api/cart/items/${ID}`,
  "POST /api/checkout/(preview|place)",
  "GET /api/orders",
  `GET /api/orders/${ID}`,
  `GET /api/orders/${ID}/events`,
  `POST /api/orders/${ID}/cancel`,
  "POST /api/chat",
  // Later
  "GET /api/orders/usual",
  `POST /api/orders/${ID}/reorder`,
  "GET /api/suggestions",
  "GET /api/attack-report",
  "POST /api/groups",
  `(GET|DELETE) /api/groups/${ID}`,
  `GET /api/groups/${ID}/menu`,
  `POST /api/groups/${ID}/items`,
  `(PATCH|DELETE) /api/groups/${ID}/items/${ID}`,
].map((route) => new RegExp(`^${route}$`));

async function handle(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = `/api/${(await params).path.join("/")}`;
  if (!ALLOWED.some((route) => route.test(`${request.method} ${path}`))) {
    return errorResponse(404, "not_found", "That address doesn't exist.");
  }
  return forward(request, path);
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
