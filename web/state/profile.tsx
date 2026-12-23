"use client";

import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { api } from "@/lib/api";
import type { Profile } from "@/lib/types";
import { useLoad } from "@/lib/use-load";

interface ProfileState {
  profile: Profile | undefined;
  error: string | undefined;
  reload: () => void;
  /** Throws a RequestError if the server rejects it. */
  save: (profile: Profile) => Promise<void>;
}
const ProfileContext = createContext<ProfileState | null>(null);

export function useProfile(): ProfileState {
  const value = useContext(ProfileContext);
  if (!value) throw new Error("useProfile needs ProfileProvider");
  return value;
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { data, error, reload, setData } = useLoad("profile", api.getProfile);
  const save = useCallback(async (profile: Profile) => setData(await api.saveProfile(profile)), [setData]);
  const value = useMemo(() => ({ profile: data, error, reload, save }), [data, error, reload, save]);
  return <ProfileContext value={value}>{children}</ProfileContext>;
}
