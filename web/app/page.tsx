import { DemoTag } from "@/components/DemoBadge";
import { LandingPage } from "@/features/account/LandingPage";
import { isMock } from "@/lib/server/config";
import { readToken } from "@/lib/server/session";

export default async function Page() {
  return <LandingPage badge={isMock() && <DemoTag />} isSignedIn={(await readToken()) !== null} />;
}
