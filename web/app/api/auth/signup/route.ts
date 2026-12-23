import { authenticate } from "@/lib/server/auth";

export function POST(request: Request) {
  return authenticate(request, "/api/auth/signup");
}
