"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef } from "react";

/** The plate that is cut while you watch. Decoration only: the page says everything in words too. */
export function HeroCut({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let stop = () => {};
    let gone = false;
    // three.js is big, so the page shows its words first.
    void import("./cut").then(({ Cut }) => {
      if (gone) return;
      try {
        const scene = new Cut(el);
        gsap.registerPlugin(ScrollTrigger);
        const trigger = ScrollTrigger.create({
          trigger: el,
          start: "top top",
          end: "bottom top",
          scrub: true,
          onUpdate: (s) => {
            scene.scroll = s.progress;
            scene.wake();
          },
        });
        stop = () => {
          trigger.kill();
          scene.close();
        };
      } catch {
        // No WebGL on this computer. The page is complete without it.
      }
    });
    return () => {
      gone = true;
      stop();
    };
  }, []);
  return <div ref={box} aria-hidden className={className} />;
}
