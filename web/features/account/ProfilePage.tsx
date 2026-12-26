"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { LogOutButton } from "@/components/LogOutButton";
import { ThemeChoice } from "@/components/ThemeChoice";
import { ErrorNote, Skeleton } from "@/components/ui/States";
import { useProfile } from "@/state/profile";
import { readNext } from "./next-page";
import { ProfileForm } from "./ProfileForm";

export function ProfilePage() {
  return <Suspense><ProfileContent /></Suspense>;
}

function ProfileContent() {
  const params = useSearchParams();
  const isWelcome = params.get("welcome") === "1";
  const { profile, error, reload } = useProfile();

  return (
    <div className="relative mx-auto max-w-3xl px-4 py-6 lg:px-8 lg:py-8">
      <h1 className="text-3xl">{isWelcome ? "First, what should Twiggy know?" : "Profile"}</h1>
      <p className="mt-2 max-w-[60ch] text-lg text-soft">
        {isWelcome
          ? "Tell Twiggy where to deliver and what you can't eat. It checks every dish against this, and you can change it later."
          : "Twiggy checks every dish and every order against these details."}
      </p>
      {error && <div className="mt-6"><ErrorNote message={error} onRetry={reload} /></div>}
      {!profile && !error && <div className="mt-8"><Skeleton lines={8} label="Loading your profile" /></div>}
      {profile && <ProfileForm saved={profile} isWelcome={isWelcome} next={isWelcome || params.has("next") ? readNext(params.get("next")) : null} />}
      {!isWelcome && (
        <>
          <section className="mt-10 rounded-card border border-rule bg-card p-4 sm:p-6"><ThemeChoice /></section>
          <div className="mt-6"><LogOutButton /></div>
        </>
      )}
    </div>
  );
}
