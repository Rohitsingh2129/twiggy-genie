"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useNotices } from "@/state/notices";

/** Only rendered once the cart has loaded in the browser, so reading
 *  `window` and `navigator` here can't differ from the server's HTML. */
export function ShareLink({ code }: { code: string }) {
  const { notify, announce } = useNotices();
  const [isCopied, setCopied] = useState(false);
  const link = `${window.location.origin}/group/${encodeURIComponent(code)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      announce("Link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify("We couldn't copy the link. Select it and copy it yourself.");
    }
  };
  // Closing the share menu without choosing an app counts as an error. Ignore it.
  const share = () => navigator.share({ title: "Join my food order", url: link }).catch(() => undefined);

  return (
    <div className="grid gap-2">
      <input readOnly value={link} aria-label="Link for your friends" onFocus={(event) => event.target.select()}
        className="min-h-11 w-full rounded-sm border border-edge bg-ticket px-3" />
      <div className="flex flex-wrap gap-2">
        <Button onClick={copy}><Icon name={isCopied ? "check" : "link"} className="size-4" />{isCopied ? "Copied" : "Copy link"}</Button>
        {"share" in navigator && <Button onClick={share}>Share link</Button>}
      </div>
    </div>
  );
}
