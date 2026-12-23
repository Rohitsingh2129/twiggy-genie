import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DemoTag } from "@/components/DemoBadge";
import { GroupPage } from "@/features/orders/GroupPage";
import { isOn } from "@/lib/features";
import { isMock } from "@/lib/server/config";

export const metadata: Metadata = { title: "Group order", referrer: "no-referrer" };

/** Open to friends without an account, so it sits outside the signed-in app. */
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  if (!isOn("groupOrders")) notFound();
  return <GroupPage code={(await params).code} badge={isMock() && <DemoTag />} />;
}
