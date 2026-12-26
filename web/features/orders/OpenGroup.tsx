"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { api, messageOf } from "@/lib/api";
import { useCart } from "@/state/cart";
import { useNotices } from "@/state/notices";
import { MemberList } from "./MemberList";
import { ShareLink } from "./ShareLink";
import { useGroup } from "./use-group";

/** What the host sees in the cart while friends can still add dishes. */
export function OpenGroup({ code, onClosed }: { code: string; onClosed: () => void }) {
  const group = useGroup(code);
  const { receive } = useCart();
  const { announce, notify } = useNotices();
  const [isBusy, setBusy] = useState(false);
  const isAlone = group?.members.length === 1;

  const close = async () => {
    setBusy(true);
    try {
      receive(await api.closeGroup(code));
      onClosed();
      announce("Group order closed to new items. Dishes already added stay in your cart.");
    } catch (error) {
      notify(messageOf(error));
      setBusy(false);
    }
  };

  return (
    <section aria-label="Group order" className="grid gap-3">
      <h3 className="text-lg">Ordering with friends</h3>
      <ShareLink code={code} />
      {isAlone && <p>Nobody has joined yet. Send the link, and their dishes will show up here.</p>}
      {group && !isAlone && <MemberList members={group.members} />}
      <Button className="justify-self-start" disabled={isBusy} onClick={close}>Close to new items</Button>
    </section>
  );
}
