import { ButtonLink } from "@/components/ui/Button";
import type { Order } from "@/lib/types";
import { ActionBar } from "./ActionBar";

interface OrderActionsProps {
  order: Order;
  /** Something else is the yellow action. */
  hasMainAction: boolean;
}

/** Takes the place of the cart's buttons once Genie has placed the order. */
export function OrderActions({ order, hasMainAction }: OrderActionsProps) {
  return (
    <ActionBar label="Your order" icon="receipt" summary={<><span className="font-bold">Your order</span> from {order.restaurant_name}</>}>
      <ButtonLink href="/orders" className="flex-1 whitespace-nowrap">See all orders</ButtonLink>
      <ButtonLink href={`/orders/${encodeURIComponent(order.id)}`} look={hasMainAction ? "plain" : "main"} className="flex-1 whitespace-nowrap">Track this order</ButtonLink>
    </ActionBar>
  );
}
