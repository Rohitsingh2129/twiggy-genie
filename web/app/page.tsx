import { DemoTag } from "@/components/DemoBadge";
import { LandingPage } from "@/features/account/LandingPage";
import { isMock } from "@/lib/server/config";

export default function Page() {
  return <LandingPage badge={isMock() && <DemoTag />} />;
}
