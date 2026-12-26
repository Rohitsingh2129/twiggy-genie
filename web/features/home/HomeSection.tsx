import type { ReactNode } from "react";
import Link from "next/link";

interface HomeSectionProps { id: string; title: string; more?: { href: string; label: string }; children: ReactNode }

export function HomeSection({ id, title, more, children }: HomeSectionProps) {
  return (
    <section aria-labelledby={id} className="mt-8">
      <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-x-4">
        <h2 id={id} className="text-xl">{title}</h2>
        {more && <Link href={more.href} className="inline-flex min-h-11 items-center underline decoration-edge underline-offset-4 hover:decoration-aubergine">{more.label}</Link>}
      </div>
      {children}
    </section>
  );
}
