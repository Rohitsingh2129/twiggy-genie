import type { Metadata } from "next";
import { RestaurantMenu } from "@/features/browse/RestaurantMenu";
import { GroupControls } from "@/features/orders/GroupControls";
import { isOn } from "@/lib/features";

export const metadata: Metadata = { title: "Menu" };

export default async function MenuPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RestaurantMenu restaurantId={id} groupControls={isOn("groupOrders") ? <GroupControls restaurantId={id} /> : null} />;
}
