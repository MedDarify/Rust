import { cn } from "cn";

/** A W drawn as a road with three stops. The last one, still ahead, is lime. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-9", className)} aria-hidden>
      <rect width="32" height="32" rx="9.5" className="fill-[#131312] dark:fill-[#f2f2ee]" />
      <path d="M7 11.5 11 21l5-10.5L21 21l4-9.5" fill="none" className="stroke-white dark:stroke-[#131312]" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="25" cy="11.5" r="2.9" className="fill-lime dark:fill-brand" />
    </svg>
  );
}
export function Logo({ className }: { className?: string }) {
  return <span className={cn("inline-flex items-center gap-2.5 text-xl font-medium tracking-tight", className)}><LogoMark />Waybill</span>;
}

/** The sign of the agents: a small dark world with light on one side. */
export function Orb({ className, live }: { className?: string; live?: boolean }) {
  return (
    <span aria-hidden className={cn("relative inline-grid size-7 shrink-0 place-items-center overflow-hidden rounded-full bg-[#17122b]", className)}>
      <span className={cn("absolute inset-[14%] rounded-full bg-[conic-gradient(from_200deg,#17122b_0_20%,#7552f2_45%,#cdbcff_62%,#7552f2_74%,#17122b_92%)]", live && "animate-[spin_7s_linear_infinite]")} />
      <span className="absolute inset-[30%] rounded-full bg-[#17122b]" />
    </span>
  );
}
