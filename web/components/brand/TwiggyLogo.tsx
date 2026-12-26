export function TwiggyMark({ className = "size-8 lg:size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" className={`shrink-0 ${className}`}>
      <rect width="64" height="64" rx="16" fill="#0E5A3C" />
      <path d="M32 54C31 44 31 36 32 27" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" />
      <path d="M32 28C29 14 18 10 7 14C10 26 21 32 32 28Z" fill="#fff" />
      <path d="M32 28C35 14 46 10 57 14C54 26 43 32 32 28Z" fill="#FFB627" />
    </svg>
  );
}

export function TwiggyLogo({ className = "text-xl lg:text-2xl", markClass }: { className?: string; markClass?: string }) {
  return <span className={`type-brand inline-flex items-center gap-2 ${className}`}><TwiggyMark className={markClass} />Twiggy</span>;
}
