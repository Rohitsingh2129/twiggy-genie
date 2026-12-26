import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/anek-latin/wdth.css";
import "@fontsource-variable/anek-devanagari/wdth.css";
import "./globals.css";
import { MotionConfig } from "@/components/MotionConfig";
import { NoticeProvider } from "@/state/notices";

export const metadata: Metadata = {
  title: { default: "Twiggy, food delivery you can order yourself or with Genie", template: "%s | Twiggy" },
  description: "Browse restaurants and order food yourself, or tell Genie, the ordering assistant, what you feel like eating. Twiggy checks every dish against your diet and allergies, and you approve every order.",
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f5f7f8",
  // Keeps the message box above the phone keyboard.
  interactiveWidget: "resizes-content",
};

// MOCK and BACKEND_URL are read when a page is requested, not when it is built.
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <MotionConfig><NoticeProvider>{children}</NoticeProvider></MotionConfig>
      </body>
    </html>
  );
}
