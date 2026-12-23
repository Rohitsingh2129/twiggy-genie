import type { Metadata } from "next";
import { RestaurantSearch } from "@/features/browse/RestaurantSearch";

export const metadata: Metadata = { title: "Restaurants" };

export default function RestaurantsPage() {
  return <RestaurantSearch />;
}
