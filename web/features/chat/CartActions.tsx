import { Button, ButtonLink } from "@/components/ui/Button";
import { cartInWords } from "@/lib/format";
import type { Cart } from "@/lib/types";
import { ActionBar } from "./ActionBar";

interface CartActionsProps {
  cart: Cart;
  /** False while a preview is open, because that has its own Place order. */
  canOrderHere: boolean;
  isWaiting: boolean;
  /** Something else is the yellow action. */
  hasMainAction: boolean;
  /** Asks Genie for a preview. It places nothing. */
  onOrderHere: () => void;
}

/** What is in the shared cart, and the two ways to order it. */
export function CartActions({ cart, canOrderHere, isWaiting, hasMainAction, onOrderHere }: CartActionsProps) {
  return (
    <ActionBar label="Order your cart" icon="bag" summary={<><span className="font-bold tabular">{cartInWords(cart)}</span> from {cart.restaurant_name}</>}>
      <ButtonLink href="/checkout" className="flex-1 whitespace-nowrap">Go to checkout</ButtonLink>
      {canOrderHere && (
        <Button look={hasMainAction ? "plain" : "main"} aria-disabled={isWaiting} onClick={() => { if (!isWaiting) onOrderHere(); }} className="flex-1 whitespace-nowrap aria-disabled:cursor-not-allowed">Order here</Button>
      )}
    </ActionBar>
  );
}
