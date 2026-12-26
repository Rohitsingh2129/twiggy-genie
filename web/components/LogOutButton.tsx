"use client";

import { useRouter } from "next/navigation";
import { api, messageOf } from "@/lib/api";
import { useNotices } from "@/state/notices";
import { Button } from "./ui/Button";

export function LogOutButton() {
  const router = useRouter();
  const { notify } = useNotices();
  const logOut = async () => {
    try {
      await api.logOut();
      router.push("/login");
    } catch (error) { notify(messageOf(error)); }
  };
  return <Button onClick={logOut}>Log out</Button>;
}
