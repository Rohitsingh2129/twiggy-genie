import type { Metadata } from "next";
import { DemoTag } from "@/components/DemoBadge";
import { SignupPage } from "@/features/account/SignupPage";
import { isMock } from "@/lib/server/config";

export const metadata: Metadata = { title: "Sign up" };

export default function Page() {
  return <SignupPage badge={isMock() && <DemoTag />} />;
}
