import { cn } from "cn";

/** A plate that a saw went through. The gap it leaves is called the kerf. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-8", className)}>
      <rect width="32" height="32" rx="10" fill="#c9f235" />
      <path fill="#1b1b17" d="M9 7h4.6v18H9a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Zm8.9 0h5.2c.9 0 1.3 1 .7 1.7L18.6 14a1 1 0 0 1-.7.3h-1.7V8.700c0-.9.8-1.700 1.700-1.700Zm-1.700 10.700h1.700a1 1 0 0 1 .7.3l5.200 5.300c.6.6.2 1.700-.7 1.700h-5.200a1.700 1.700 0 0 1-1.700-1.700Z" />
    </svg>
  );
}
export function Logo({ className }: { className?: string }) {
  return <span className={cn("flex items-center gap-2.5 text-lg font-semibold tracking-tight", className)}><LogoMark />Kerf</span>;
}
