import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AttackReportPage } from "@/features/report/AttackReportPage";
import { isOn } from "@/lib/features";

export const metadata: Metadata = { title: "Safety tests" };

export default function Page() {
  if (!isOn("attackReport")) notFound();
  return <AttackReportPage />;
}
