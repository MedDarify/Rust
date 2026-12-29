"use client";

import { Sparkline } from "@/components/charts/Sparkline";
import CountUp from "@/components/reactbits/CountUp";
import { cn } from "@/lib/utils";

export interface Stat {
  label: string;
  value: number;
  suffix?: string;
  prefix?: string;
  decimals?: number;
  detail?: React.ReactNode;
  /** Draws the last weeks or days as a small line. */
  trend?: number[];
}

function StatTile({ label, value, suffix, prefix, decimals = 0, detail, trend, className }: Stat & { className?: string }) {
  return (
    <div className={cn("flex min-h-36 flex-col justify-between gap-5 rounded-2xl bg-card p-4 sm:p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium">{label}</p>
        {trend && <Sparkline values={trend} className="hidden h-8 w-24 shrink-0 sm:block" />}
      </div>
      <div>
        <p className="font-display text-3xl leading-none font-medium tracking-tight sm:text-4xl xl:text-5xl">
          {prefix && <span className="mr-1.5 mb-1 block text-sm tracking-normal sm:inline sm:text-lg text-muted-foreground">{prefix.trim()}</span>}
          <CountUp to={value} duration={0.9} separator="," suffix={suffix} decimals={decimals} />
        </p>
        <p className="mt-2 min-h-4 text-xs text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}

/** The first number is the one to read, so it stands on black. */
export function StatRow({ stats, className }: { stats: Stat[]; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 lg:grid-cols-4", className)}>
      {stats.map((stat, index) => (
        <StatTile key={stat.label} {...stat} className={index === 0 ? "tile-ink" : undefined} />
      ))}
    </div>
  );
}
