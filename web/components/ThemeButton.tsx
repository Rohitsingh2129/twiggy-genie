"use client";

import { looksDark, useTheme } from "@/state/theme";
import { Icon } from "./ui/Icon";

/** For the coloured headers. The full choice, with System, is on the profile page. */
export function ThemeButton({ className = "" }: { className?: string }) {
  const { theme, choose } = useTheme();
  return (
    <button type="button" onClick={() => choose(looksDark(theme) ? "light" : "dark")}
      className={`size-11 shrink-0 items-center justify-center rounded-sm hover:bg-on-brand/15 ${className || "flex"}`}>
      <span className="dark:hidden"><Icon name="moon" /><span className="sr-only">Use dark colours</span></span>
      <span className="hidden dark:block"><Icon name="sun" /><span className="sr-only">Use light colours</span></span>
    </button>
  );
}
