"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import type { Recipe } from "@/gen/views";
import { paint, png, SIZES } from "./painter";

/** A picture from its recipe. It is drawn when it comes into view. */
export function Picture({ recipe, size = 480, className, fill }: { recipe: Recipe; size?: number; className?: string; fill?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  const key = JSON.stringify(recipe);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const see = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      see.disconnect();
      try {
        paint(JSON.parse(key) as Recipe, el, size);
        setDrawn(true);
      } catch {
        // No WebGL in this browser: its colours stay.
      }
    }, { rootMargin: "200px" });
    see.observe(el);
    return () => see.disconnect();
  }, [key, size]);
  const [w, h] = SIZES[recipe.ratio];
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={recipe.prompt}
      className={cn("block w-full transition-[scale,filter] duration-700 ease-out", !drawn && "scale-[1.04] blur-md", fill ? "h-full object-cover" : "h-auto", className)}
      style={{ aspectRatio: fill ? undefined : `${w} / ${h}`, background: `linear-gradient(150deg, ${recipe.colors.join(", ")}, ${recipe.colors[0]})` }}
    />
  );
}

export async function savePicture(recipe: Recipe, name = recipe.prompt) {
  save(await png(recipe), `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "picture"}.png`);
}
/** Gives a file to the person, without a trip to the server. */
export function save(data: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
