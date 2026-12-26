import { askAgain } from "@/lib/format";
import type { PlaceResult, Preview } from "@/lib/types";
import { buildPreview } from "./cart";
import { Failure } from "./failure";
import { placeOrder } from "./orders";
import type { Account } from "./store";

export const PREVIEW_SECONDS = 300;

export function previewCheckout(account: Account): Preview {
  if (!account.cart.lines.length) throw new Failure(409, "cart_empty", "Your cart is empty. Add a dish first.");
  if (!account.profile.address) throw new Failure(422, "address_missing", "Add a delivery address in your profile first.");
  return buildPreview(account, PREVIEW_SECONDS);
}

/** The same rules as a yes to Genie: one valid preview, and a second yes when needed. */
export function placeCheckout(account: Account, confirmationId: string): PlaceResult {
  const { preview } = account;
  if (preview?.confirmation_id !== confirmationId) throw new Failure(409, "preview_used", "That preview was already used or replaced. Ask for a new one.");
  if (Date.parse(preview.expires_at) < Date.now()) throw new Failure(409, "preview_expired", "That preview ran out of time, so nothing was ordered.");
  if (preview.cart_version !== account.cart.version) throw new Failure(409, "preview_void", "Your cart changed after that preview, so nothing was ordered.");
  if (preview.checks.some((check) => check.status === "fail")) throw new Failure(409, "preview_failed", "A safety check failed, so nothing was ordered.");
  if (preview.requires_extra_confirmation && preview.confirmations_received === 0) {
    const again = buildPreview(account, PREVIEW_SECONDS, 1);
    return { status: "needs_confirmation", message: askAgain(again), preview: again };
  }
  return { status: "placed", order: placeOrder(account) };
}
