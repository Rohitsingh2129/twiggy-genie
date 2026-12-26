"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useProfile } from "@/state/profile";
import { ErrorNote } from "./ui/States";

/** Shown on top of every page while the profile can't be loaded. The profile
 *  page has its own message. Without a diet the profile isn't finished, so every
 *  other page leads to the form. */
export function ProfileProblem() {
  const { profile, error, reload } = useProfile();
  const pathname = usePathname();
  const router = useRouter();
  const isUnfinished = profile?.diet === null && pathname !== "/profile";
  useEffect(() => { if (isUnfinished) router.replace(`/profile?welcome=1${pathname === "/chat" ? "&next=/chat" : ""}`); }, [isUnfinished, pathname, router]);
  if (!error || pathname === "/profile") return null;
  return <ErrorNote message={`Your profile didn't load. ${error}`} onRetry={reload} retryLabel="Load my profile again" />;
}
