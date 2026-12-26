"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { api, messageOf } from "@/lib/api";
import { useCart } from "@/state/cart";
import { useNotices } from "@/state/notices";
import { OpenGroup } from "./OpenGroup";
import { ShareLink } from "./ShareLink";

/** Group ordering for the host. Without `restaurantId` it sits in the cart column.
 *  With it, it sits on that restaurant's menu page. */
export function GroupControls({ restaurantId }: { restaurantId?: string }) {
  const { cart } = useCart();
  const box = useRef<HTMLDivElement>(null);
  // Starting and closing both remove the pressed button, so focus moves here.
  const focusBox = () => box.current?.focus();
  if (!cart) return null;

  const target = restaurantId ?? cart.restaurant_id;
  // One cart holds one restaurant, so other menus can't join this group.
  const isElsewhere = cart.restaurant_id !== null && cart.restaurant_id !== target;
  if (!target || isElsewhere) return null;

  return (
    <div ref={box} tabIndex={-1} className="outline-none">
      {!cart.group_code ? <StartGroup restaurantId={target} onStarted={focusBox} />
        : !restaurantId ? <OpenGroup code={cart.group_code} onClosed={focusBox} />
        : <MenuPageShare code={cart.group_code} />}
    </div>
  );
}

function MenuPageShare({ code }: { code: string }) {
  return (
    <div className="grid max-w-md gap-2">
      <p>Your group order is open. Friends add their dishes with this link.</p>
      <ShareLink code={code} />
    </div>
  );
}

function StartGroup({ restaurantId, onStarted }: { restaurantId: string; onStarted: () => void }) {
  const { reload } = useCart();
  const { announce, notify } = useNotices();
  const [isBusy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    try {
      await api.createGroup(restaurantId);
      await reload();
      onStarted();
      announce("Group order started. Copy the link and send it to your friends.");
    } catch (error) {
      notify(messageOf(error));
      setBusy(false);
    }
  };
  return <Button disabled={isBusy} onClick={start}><Icon name="people" />Order with friends</Button>;
}
