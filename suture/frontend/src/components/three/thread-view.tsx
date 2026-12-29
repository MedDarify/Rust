"use client";

import { useEffect, useRef } from "react";
import { cn } from "cn";

/** The five papers of a visit on one thread. It is a picture, so it has no controls. */
export function ThreadView({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let gone = false;
    let stage: { close: () => void } | undefined;
    const css = getComputedStyle(document.documentElement);
    const fonts = ["--font-source", "--font-hanken"].map((v) => document.fonts.load(`500 40px ${css.getPropertyValue(v)}`));
    void Promise.all([import("./thread"), ...fonts]).then(([{ ThreadStage }]) => {
      if (gone || !box.current) return;
      try {
        stage = new ThreadStage(box.current);
        box.current.dataset.ready = "yes";
      } catch {
        // No WebGL. The page says the same in words.
      }
    }, () => undefined);
    return () => {
      gone = true;
      stage?.close();
    };
  }, []);
  return <div ref={box} role="img" aria-label="Five papers of one visit, booked, seen, signed, sent and paid, sewn together with a green thread" className={cn("relative opacity-0 transition-opacity duration-700 data-[ready]:opacity-100", className)} />;
}
