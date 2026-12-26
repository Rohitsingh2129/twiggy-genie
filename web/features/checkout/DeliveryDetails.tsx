"use client";

import Link from "next/link";
import type { Preview } from "@/lib/types";
import { useProfile } from "@/state/profile";

/** `preview` is null while there is no current one. The time then has no value,
 *  because only the server works it out. */
export function DeliveryDetails({ preview, isUpdating }: { preview: Preview | null; isUpdating: boolean }) {
  const { profile } = useProfile();
  const saved = profile?.address ? `${profile.address}, ${profile.city}` : null;
  const address = preview?.address ?? saved;

  return (
    <section aria-labelledby="checkout-delivery" className="rounded-sm border border-rule bg-ticket px-4 py-4 @2xl:px-6">
      <h2 id="checkout-delivery" className="text-xl">Delivery</h2>
      <dl className="mt-3 grid gap-3">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4">
          <dt className="text-[0.9375rem] text-aubergine-soft">Address</dt>
          <dd className="col-start-1 font-semibold wrap-any">{address ?? (profile ? "No address saved yet" : "Loading")}</dd>
          {(address || profile) && (
            <dd className="col-start-2 row-span-2 row-start-1">
              <Link href="/profile?next=/checkout" className="inline-flex min-h-11 items-center underline decoration-edge underline-offset-4 hover:decoration-aubergine">
                {address ? "Change" : "Add"}<span className="sr-only"> delivery address</span>
              </Link>
            </dd>
          )}
        </div>
        <div>
          <dt className="text-[0.9375rem] text-aubergine-soft">Arrives in</dt>
          <dd className="font-semibold">{preview ? `About ${preview.eta_minutes} minutes` : isUpdating ? "Checking" : "Comes with the total"}</dd>
        </div>
      </dl>
    </section>
  );
}
