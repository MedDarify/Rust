import { cn } from "cn";

/** After "Liquid Glass" by suraj-xd on 21st.dev: what lies behind the pane is bent, like through thick glass. */
export function LiquidGlass({ className, children, ...props }: React.ComponentProps<"div">) {
  return (
    <div className={cn("relative isolate rounded-full shadow-[var(--glass-shade)]", className)} {...props}>
      <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden rounded-[inherit]">
        <div className="absolute inset-0 backdrop-blur-[10px] backdrop-saturate-150" style={{ filter: "url(#gloam-bend)" }} />
        <div className="absolute inset-0 bg-[var(--glass)]" />
        <div className="absolute inset-0 rounded-[inherit] border border-[var(--glass-edge)] shadow-[inset_1.5px_1.5px_1px_rgb(255_255_255/0.5),inset_-1px_-1px_2px_rgb(255_255_255/0.35)] dark:shadow-[inset_1px_1px_1px_rgb(255_255_255/0.12)]" />
      </div>
      {children}
    </div>
  );
}
/** The bend itself. It has to be on the page once. */
export const GlassFilter = () => (
  <svg aria-hidden className="pointer-events-none absolute size-0">
    <filter id="gloam-bend" x="0%" y="0%" width="100%" height="100%" filterUnits="objectBoundingBox">
      <feTurbulence type="fractalNoise" baseFrequency="0.004 0.009" numOctaves={1} seed={17} result="noise" />
      <feGaussianBlur in="noise" stdDeviation="3" result="soft" />
      <feDisplacementMap in="SourceGraphic" in2="soft" scale="60" xChannelSelector="R" yChannelSelector="G" />
    </filter>
  </svg>
);
