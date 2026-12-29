import { cn } from "cn";

/** One line through the ward: down, up, down, up, and the round that ends it. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-8 shrink-0", className)}>
      <defs>
        <linearGradient id="wl" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2fc284" />
          <stop offset="1" stopColor="#086341" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="10" fill="url(#wl)" />
      <path d="M7 11l3.6 10L15 12.5 18.6 21l3.3-8.2" fill="none" stroke="#fff" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24.2" cy="9.4" r="1.9" fill="#fff" />
    </svg>
  );
}
export function Logo({ className }: { className?: string }) {
  return <span className={cn("inline-flex items-center gap-2.5", className)}><LogoMark /><span className="wide text-lg font-semibold">Wardline</span></span>;
}
