import { cn } from "cn";

/** One thread, three stitches. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-8", className)}>
      <rect width="32" height="32" rx="8" className="fill-green-deep dark:fill-mint" />
      <path d="M5 21.5C11 25.5 21 6.5 27 10.5" fill="none" stroke="#7fdcb0" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M8.2 16.8l3.8 8.4M14 11.4l4 9.2M20.4 6.8l3.6 8.4" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
export function Logo({ className }: { className?: string }) {
  return <span className={cn("inline-flex items-center gap-2.5 text-xl font-semibold tracking-tight", className)}><LogoMark />Suture</span>;
}
