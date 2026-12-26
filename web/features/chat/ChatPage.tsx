import type { ReactNode } from "react";
import { GenieLogo } from "@/components/brand/GenieLogo";
import { ChatPanel } from "./ChatPanel";
import { GenieBar } from "./GenieBar";

export function ChatPage({ starters }: { starters: ReactNode }) {
  return (
    <div data-look="genie" className="flex h-full flex-col">
      <GenieBar><h1 className="lg:pl-2"><span className="sr-only">Chat with </span><GenieLogo /></h1></GenieBar>
      <div className="min-h-0 flex-1">
        <ChatPanel look="page" hasMainAction={false} starters={starters} />
      </div>
    </div>
  );
}
