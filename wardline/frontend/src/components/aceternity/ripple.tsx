"use client";

import { useState } from "react";
import { cn } from "cn";

/** From Aceternity UI (Background Ripple Effect): a field of cells, a click sends a wave through it. */
export function RippleField({ rows = 8, cols = 24, size = 56, className }: { rows?: number; cols?: number; size?: number; className?: string }) {
  const [from, setFrom] = useState<{ row: number; col: number; n: number } | null>(null);
  return (
    <div aria-hidden className={cn("absolute inset-0 overflow-hidden", className)}>
      <div key={from?.n ?? 0} className="mx-auto grid" style={{ gridTemplateColumns: `repeat(${cols}, ${size}px)`, width: cols * size }}>
        {Array.from({ length: rows * cols }, (_, i) => {
          const row = Math.floor(i / cols);
          const col = i % cols;
          const far = from ? Math.hypot(from.row - row, from.col - col) : 0;
          return (
            <div
              key={i}
              onClick={() => setFrom({ row, col, n: (from?.n ?? 0) + 1 })}
              className={cn("border-[0.5px] border-brand/25 bg-brand/5 opacity-40 transition-opacity duration-150 hover:opacity-90", from && "animate-cell-ripple")}
              style={{ height: size, "--delay": `${far * 55}ms`, "--duration": `${200 + far * 80}ms` } as React.CSSProperties}
            />
          );
        })}
      </div>
    </div>
  );
}
