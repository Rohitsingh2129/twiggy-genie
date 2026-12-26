"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { BAR_COLOURS, THEME_COOKIE, type Theme } from "@/lib/theme";

const A_YEAR = 31_536_000; // seconds

interface ThemeState {
  theme: Theme;
  choose: (theme: Theme) => void;
}
const ThemeContext = createContext<ThemeState | null>(null);

export function useTheme(): ThemeState {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme needs ThemeProvider");
  return value;
}

export const looksDark = (theme: Theme) =>
  theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);

function paintBrowserBars(theme: Theme) {
  const colour = BAR_COLOURS[looksDark(theme) ? "dark" : "light"];
  for (const meta of document.querySelectorAll<HTMLMetaElement>("meta[name=theme-color]")) meta.content = colour;
}

/** The server has already drawn the saved theme, so this only handles changes. */
export function ThemeProvider({ saved, children }: { saved: Theme; children: ReactNode }) {
  const [theme, setTheme] = useState(saved);
  const choose = useCallback((next: Theme) => {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=${A_YEAR}; samesite=lax`;
    paintBrowserBars(next);
  }, []);

  useEffect(() => {
    const device = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => paintBrowserBars(theme);
    device.addEventListener("change", onChange);
    return () => device.removeEventListener("change", onChange);
  }, [theme]);

  return <ThemeContext value={{ theme, choose }}>{children}</ThemeContext>;
}
