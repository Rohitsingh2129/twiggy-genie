import type { Metadata } from "next";
import { ChatPage } from "@/features/chat/ChatPage";
import { Suggestions } from "@/features/orders/Suggestions";
import { UsualOrders } from "@/features/orders/UsualOrders";
import { isOn } from "@/lib/features";

export const metadata: Metadata = { title: "Chat with Genie" };

export default function Page() {
  return <ChatPage starters={<>{isOn("usual") && <UsualOrders />}{isOn("suggestions") && <Suggestions />}</>} />;
}
