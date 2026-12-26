import type { Metadata } from "next";
import { DemoTag } from "@/components/DemoBadge";
import { CreditsPage } from "@/features/credits/CreditsPage";
import { isMock } from "@/lib/server/config";
import { readToken } from "@/lib/server/session";

export const metadata: Metadata = { title: "Photo credits" };

export default async function Page() {
  return <CreditsPage badge={isMock() && <DemoTag />} isSignedIn={(await readToken()) !== null} />;
}
