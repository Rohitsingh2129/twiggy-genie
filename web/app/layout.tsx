import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import "@fontsource-variable/anek-latin/wdth.css";
import "@fontsource-variable/anek-devanagari/wdth.css";
import "./globals.css";
import { MotionConfig } from "@/components/MotionConfig";
import { BAR_COLOURS, readTheme, THEME_COOKIE } from "@/lib/theme";
import { NoticeProvider } from "@/state/notices";
import { ThemeProvider } from "@/state/theme";

export const metadata: Metadata = {
  title: { default: "Twiggy, food delivery you can order yourself or with Genie", template: "%s | Twiggy" },
  description: "Browse restaurants and order food yourself, or tell Genie, the ordering assistant, what you feel like eating. Twiggy checks every dish against your diet and allergies, and you approve every order.",
};

const readSavedTheme = async () => readTheme((await cookies()).get(THEME_COOKIE)?.value);

export async function generateViewport(): Promise<Viewport> {
  const theme = await readSavedTheme();
  return {
    width: "device-width",
    initialScale: 1,
    themeColor: theme === "system"
      ? (["light", "dark"] as const).map((it) => ({ media: `(prefers-color-scheme: ${it})`, color: BAR_COLOURS[it] }))
      : BAR_COLOURS[theme],
    // Keeps the message box above the phone keyboard.
    interactiveWidget: "resizes-content",
  };
}

// MOCK and BACKEND_URL are read when a page is requested, not when it is built.
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = await readSavedTheme();
  return (
    <html lang="en-IN" data-theme={theme}>
      <body>
        <ThemeProvider saved={theme}><MotionConfig><NoticeProvider>{children}</NoticeProvider></MotionConfig></ThemeProvider>
      </body>
    </html>
  );
}
