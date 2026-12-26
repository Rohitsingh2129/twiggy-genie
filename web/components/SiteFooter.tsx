import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mx-auto mt-10 flex max-w-7xl flex-wrap items-center justify-between gap-x-6 border-t border-rule px-4 py-4 text-soft lg:px-8">
      <p>Twiggy delivers in six Indian cities.</p>
      <Link href="/credits" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">Photo credits</Link>
    </footer>
  );
}
