"use client";

import { Button } from "@/components/ui/Button";
import { rupees } from "@/lib/format";
import type { Preview } from "@/lib/types";
import { useCart } from "@/state/cart";
import { useChat } from "@/state/chat";
import type { Message } from "@/state/chat-reducer";
import { useTicketSheet } from "@/state/ticket-sheet";

/** One line about a preview. The full preview lives on the ticket. */
export function PreviewPart({ preview }: { preview: Preview }) {
  const chat = useChat();
  const { cart } = useCart();
  const { setOpen } = useTicketSheet();
  const total = rupees(preview.total);

  if (preview !== chat.preview) {
    return <p className="text-aubergine-soft">{isLatestPreview(chat.messages, preview) ? `Preview for ${total}, now closed.` : `Preview for ${total}, replaced by a newer one.`}</p>;
  }
  if (chat.previewProblem || (cart && cart.version > preview.cart_version)) {
    return <p className="text-aubergine-soft">Preview for {total}, no longer valid.</p>;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="font-semibold">Order ready to check, <span className="tabular">{total}</span></p>
      <p className="hidden text-aubergine-soft lg:block">It&apos;s on the ticket beside this chat.</p>
      <Button className="lg:hidden" onClick={() => setOpen(true)}>Check the order</Button>
    </div>
  );
}

function isLatestPreview(messages: Message[], preview: Preview): boolean {
  const last = messages.flatMap((message) => message.parts).findLast((part) => part.kind === "preview");
  return last?.preview === preview;
}
