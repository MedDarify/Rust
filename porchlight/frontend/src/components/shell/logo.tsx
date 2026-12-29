import { cn } from "cn";

/** A porch lantern. It glows as long as the team works, and goes dark when somebody turns the lights out. */
export function LogoMark({ on = true, className }: { on?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-8 shrink-0", className)}>
      <rect width="32" height="32" rx="9" fill="#14392f" />
      <circle cx="16" cy="18.5" r="11" fill="#f4c95d" className={cn("transition-opacity duration-500", on ? "opacity-20" : "opacity-0")} />
      <circle cx="16" cy="6.7" r="1.7" fill="none" stroke="#fff" strokeWidth="1.3" />
      <path d="M9.2 13.6 15.3 9.2a1.2 1.2 0 0 1 1.4 0l6.1 4.4z" fill="#fff" />
      <path d="M11 14.8h10l-1.3 8.4h-7.4z" className="transition-[fill] duration-500" fill={on ? "#f4c95d" : "#3f6459"} />
      <rect x="11" y="24.4" width="10" height="2" rx="1" fill="#fff" />
    </svg>
  );
}
export function Logo({ on, light, className }: { on?: boolean; light?: boolean; className?: string }) {
  return <span className={cn("inline-flex items-center gap-2.5 text-[1.0625rem] font-semibold tracking-[-0.02em]", light && "text-white", className)}><LogoMark on={on} />Porchlight</span>;
}
/** What stands in front of everything a helper says. */
export function HelperMark({ className, on = true }: { className?: string; on?: boolean }) {
  return (
    <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-pine", className)}>
      <svg viewBox="6 4 20 24" className="size-[62%]"><path d="M9.2 13.6 15.3 9.2a1.2 1.2 0 0 1 1.4 0l6.1 4.4z" fill="#fff" /><path d="M11 14.8h10l-1.3 8.4h-7.4z" fill={on ? "#f4c95d" : "#3f6459"} /><rect x="11" y="24.4" width="10" height="2" rx="1" fill="#fff" /></svg>
    </span>
  );
}
