"use client";

import { usePathname } from "next/navigation";
import { useProfile } from "@/state/profile";
import { ErrorNote } from "./ui/States";

/** Shown on top of every page while the profile can't be loaded. The profile
 *  page has its own message. */
export function ProfileProblem() {
  const { error, reload } = useProfile();
  const pathname = usePathname();
  if (!error || pathname === "/profile") return null;
  return <ErrorNote message={`Your profile didn't load. ${error}`} onRetry={reload} retryLabel="Load my profile again" />;
}
