import type { ReactNode } from "react";
import Link from "next/link";

/** The bar above pages that work without an account. */
export function PublicHeader({ badge, children }: { badge: ReactNode; children?: ReactNode }) {
  return (
    <header className="mx-auto flex w-full max-w-7xl items-center gap-4 px-4 lg:px-8">
      <Link href="/" className="type-wide mr-auto flex min-h-16 items-center text-2xl font-extrabold">Twiggy</Link>
      {badge}
      {children}
    </header>
  );
}
