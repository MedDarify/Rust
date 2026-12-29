import { cn } from "cn";

/** A pen stroke on a green tile. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-8", className)}>
      <rect width="32" height="32" rx="9" fill="var(--logo, #0b8043)" />
      <path d="M6.500 21c3.200-7.800 6.200-11.300 7.300-10.200 1.200 1.300-3.500 9.200-1.900 9.600 1.500.3 3.100-5 4.500-4.600 1.200.4-.7 3.900.5 4.200 1.700.4 3.600-3.300 8.600-5.200" fill="none" stroke="#fff" strokeWidth="2.300" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-lg font-semibold", className)}>
      <LogoMark className="size-8" />
      <span className="tracking-tight">Countersign</span>
    </span>
  );
}
