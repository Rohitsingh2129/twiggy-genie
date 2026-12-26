import Image from "next/image";

export interface PhotoCredit {
  file: string;
  shows: string;
  title: string;
  author: string;
  licence: string;
  licence_url: string;
  source: string;
  changes: string;
}

export function CreditRow({ credit: { file, shows, title, author, licence, licence_url, source, changes } }: { credit: PhotoCredit }) {
  return (
    <li className="flex items-start gap-4 rounded-card border border-rule bg-card p-3">
      <span className="photo relative block w-28 shrink-0 overflow-hidden rounded-sm bg-tint">
        <Image src={`/food/${file}`} alt="" width={112} height={84} className="aspect-4/3 w-full object-cover" />
      </span>
      <div className="min-w-0 flex-1 wrap-any">
        <p className="text-lg leading-tight font-semibold">{shows}</p>
        <p><SafeLink href={source}>{title}</SafeLink></p>
        <p className="text-soft">By {author}</p>
        <p className="flex flex-wrap items-center gap-x-3 text-soft"><SafeLink href={licence_url}>{licence}</SafeLink> <span>{changes}</span></p>
      </div>
    </li>
  );
}

function SafeLink({ href, children }: { href: string; children: string }) {
  if (!href.startsWith("https://")) return children;
  return <a href={href} rel="noreferrer" className="inline-block py-2.5 text-link underline decoration-edge underline-offset-4 hover:decoration-link">{children}</a>;
}
