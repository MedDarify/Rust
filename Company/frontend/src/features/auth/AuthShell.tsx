import Link from "next/link";

import LogoMark from "@/components/LogoMark";
import SpotlightCard from "@/components/reactbits/SpotlightCard";
import ThemeToggle from "@/components/ThemeToggle";
import { cn } from "@/lib/utils";
import { siteName } from "@/types/site";

/** The form on the left, three bars on their way to green on the right. */
export function AuthShell({ children, title, aside }: { children: React.ReactNode; title: string; aside: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <main className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-full font-display text-xl font-medium tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LogoMark />
            {siteName}
          </Link>
          <ThemeToggle />
        </div>
        <div className="mx-auto my-auto w-full max-w-md py-12">{children}</div>
      </main>
      <div className="hidden p-3 lg:block">
        <SpotlightCard
          theme="dark"
          spotlightColor="#2ddb7a"
          spotlightSize={460}
          intensity={0.16}
          style={{ "--spotlight-card-surface": "var(--tile)" } as React.CSSProperties}
          className="tile-ink sticky! top-3 flex h-[calc(100svh-1.5rem)] flex-col justify-between gap-10 rounded-[2.5rem]! p-12! shadow-none!"
        >
          <p className="max-w-lg font-display text-6xl leading-[1.02] font-medium tracking-tight">{title}</p>
          {aside}
        </SpotlightCard>
      </div>
    </div>
  );
}

const BARS = [
  { label: "To do", look: "w-3/5 bg-white text-ink" },
  { label: "In progress", look: "w-4/5 bg-white/16 text-white [animation-delay:120ms]" },
  { label: "Done", look: "w-full bg-signal text-ink [animation-delay:240ms]" },
];

export function StageBars() {
  return (
    <ul className="flex flex-col gap-2">
      {BARS.map(({ label, look }) => (
        <li key={label} className={cn("flex h-20 animate-fill items-center rounded-full px-8 font-display text-2xl font-medium", look)}>
          {label}
        </li>
      ))}
    </ul>
  );
}
