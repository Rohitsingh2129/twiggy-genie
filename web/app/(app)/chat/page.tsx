import type { Metadata } from "next";
import { ChatPanel } from "@/features/chat/ChatPanel";
import { Suggestions } from "@/features/orders/Suggestions";
import { UsualOrders } from "@/features/orders/UsualOrders";
import { isOn } from "@/lib/features";

export const metadata: Metadata = { title: "Chat with Genie" };

export default function ChatPage() {
  return <ChatPanel starters={<>{isOn("usual") && <UsualOrders />}{isOn("suggestions") && <Suggestions />}</>} />;
}
