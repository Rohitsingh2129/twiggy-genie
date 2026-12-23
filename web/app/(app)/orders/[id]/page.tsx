import type { Metadata } from "next";
import { OrderTracking } from "@/features/orders/OrderTracking";

export const metadata: Metadata = { title: "Track order" };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  return <OrderTracking orderId={(await params).id} />;
}
