import { redirect } from "next/navigation";
import { searchHref } from "@/lib/search";

export default function RestaurantsPage() {
  redirect(searchHref({ tab: "restaurants" }));
}
