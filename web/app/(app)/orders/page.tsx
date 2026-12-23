import type { Metadata } from "next";
import { OrderHistory } from "@/features/orders/OrderHistory";

export const metadata: Metadata = { title: "Orders" };

export default function OrdersPage() {
  return <OrderHistory />;
}
