import type { ReactNode } from "react";
import Link from "next/link";
import { TwiggyLogo } from "@/components/brand/TwiggyLogo";
import { ThemeButton } from "@/components/ThemeButton";

/** The bar above pages that work without an account. */
export function PublicHeader({ badge, children }: { badge: ReactNode; children?: ReactNode }) {
  return (
    <header className="on-brand-bar">
      <div className="mx-auto flex w-full max-w-7xl items-center gap-2 px-4 lg:px-8">
        <Link href="/" className="mr-auto flex min-h-16 items-center"><TwiggyLogo /></Link>
        {badge}
        <ThemeButton />
        {children}
      </div>
    </header>
  );
}
