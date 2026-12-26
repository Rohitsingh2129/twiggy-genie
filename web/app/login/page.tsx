import type { Metadata } from "next";
import { DemoTag } from "@/components/DemoBadge";
import { LoginPage } from "@/features/account/LoginPage";
import { readNext } from "@/features/account/next-page";
import { demoLogin } from "@/lib/server/demo-info";

export const metadata: Metadata = { title: "Log in" };

export default async function Page({ searchParams }: { searchParams: Promise<{ expired?: string; next?: string }> }) {
  const [demo, { expired, next }] = await Promise.all([demoLogin(), searchParams]);
  return <LoginPage badge={demo && <DemoTag />} demo={demo} isExpired={expired === "1"} next={readNext(next)} />;
}
