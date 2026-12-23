import type { Metadata } from "next";
import { DemoTag } from "@/components/DemoBadge";
import { LoginPage } from "@/features/account/LoginPage";
import { demoLogin } from "@/lib/server/demo-info";

export const metadata: Metadata = { title: "Log in" };

export default async function Page({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const demo = await demoLogin();
  return <LoginPage badge={demo && <DemoTag />} demo={demo} isExpired={(await searchParams).expired === "1"} />;
}
