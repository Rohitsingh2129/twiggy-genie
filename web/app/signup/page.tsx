import type { Metadata } from "next";
import { DemoTag } from "@/components/DemoBadge";
import { readNext } from "@/features/account/next-page";
import { SignupPage } from "@/features/account/SignupPage";
import { isMock } from "@/lib/server/config";

export const metadata: Metadata = { title: "Sign up" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <SignupPage badge={isMock() && <DemoTag />} next={readNext((await searchParams).next)} />;
}
