export function GenieMark({ className = "size-8 lg:size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" className={`shrink-0 ${className}`}>
      <rect width="64" height="64" rx="16" fill="#4B2A8C" />
      <path d="M20 33C15 39 8 38 8 32C8 28 13 27 16 29" fill="none" stroke="#FFB627" strokeWidth="4" strokeLinecap="round" />
      <path d="M20 33H42C49 33 53 29 58 27C56 38 48 47 38 47H29C22 47 18 40 18 33Z" fill="#FFB627" />
      <path d="M25 53H42" stroke="#FFB627" strokeWidth="5" strokeLinecap="round" />
      <path d="M32 8C33 15 35 17 42 18C35 19 33 21 32 28C31 21 29 19 22 18C29 17 31 15 32 8Z" fill="#fff" />
    </svg>
  );
}

export function GenieLogo({ className = "text-xl lg:text-2xl", markClass }: { className?: string; markClass?: string }) {
  return <span className={`type-brand inline-flex items-center gap-2 ${className}`}><GenieMark className={markClass} />Genie</span>;
}
