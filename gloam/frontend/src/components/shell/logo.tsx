import { cn } from "cn";

/** The sun, half under the horizon. The three lines below it are its light on the water. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <defs>
        <linearGradient id="gloam-sun" x1="16" y1="4" x2="16" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffc56b" />
          <stop offset=".5" stopColor="#ff7f4d" />
          <stop offset="1" stopColor="#7a63f0" />
        </linearGradient>
      </defs>
      <path d="M4.5 16a11.5 11.5 0 0 1 23 0z" fill="url(#gloam-sun)" />
      <path d="M6.8 20.1h18.4M9.6 24h12.8M13 27.8h6" stroke="url(#gloam-sun)" strokeWidth="2.3" strokeLinecap="round" fill="none" />
    </svg>
  );
}
export const Logo = ({ className }: { className?: string }) => <span className={cn("inline-flex items-center gap-2 text-lg font-semibold tracking-[-0.03em]", className)}><LogoMark className="size-7" />Gloam</span>;
