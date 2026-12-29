"use client";

import { motion, useMotionValueEvent, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef, useState } from "react";

import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";

/** How far the page scrolls for each new card, in viewport heights. */
const STEP = 55;

/**
 * Cards that pile up while the page scrolls: each one arrives tilted, lands
 * flat, and tips back as the next one covers it. Written for this project,
 * after the "tilt stack scroll" idea on 21st.dev.
 *
 * With reduced motion, or on a very short screen, the cards are a plain list.
 */
export function TiltStackScroll({
  heading,
  cards,
  className,
}: {
  heading: React.ReactNode;
  cards: Array<{ id: string; content: React.ReactNode }>;
  className?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const moves = useMediaQuery("(prefers-reduced-motion: no-preference) and (min-height: 640px)");
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  const position = useTransform(scrollYProgress, [0, 1], [0, cards.length - 1]);
  const [current, setCurrent] = useState(0);
  useMotionValueEvent(position, "change", (value) => setCurrent(Math.round(value)));

  return (
    <div
      ref={track}
      className={cn("relative", className)}
      style={moves ? { height: `${100 + (cards.length - 1) * STEP}svh` } : undefined}
    >
      <div
        className={cn(
          "mx-auto grid max-w-[88rem] gap-10 px-6 sm:px-16 md:grid-cols-[1fr_1.4fr] md:gap-12",
          moves ? "sticky top-0 h-svh content-center items-center overflow-hidden pt-16" : "py-20",
        )}
      >
        <div>
          {heading}
          {moves && (
            <div aria-hidden className="mt-6 flex items-center gap-3 md:mt-8">
              <div className="flex gap-1.5">
                {cards.map((card, index) => (
                  <span
                    key={card.id}
                    className={cn(
                      "h-1.5 w-7 rounded-full transition-colors duration-300",
                      index <= current ? "bg-foreground" : "bg-foreground/15",
                    )}
                  />
                ))}
              </div>
              <span className="text-sm text-muted-foreground tabular-nums">
                {current + 1} of {cards.length}
              </span>
            </div>
          )}
        </div>
        <ol className={moves ? "relative h-72 [perspective:1100px] sm:h-80" : "flex flex-col gap-4"}>
          {cards.map((card, index) =>
            moves ? (
              <StackedCard key={card.id} index={index} position={position}>
                {card.content}
              </StackedCard>
            ) : (
              <li key={card.id}>{card.content}</li>
            ),
          )}
        </ol>
      </div>
    </div>
  );
}

function StackedCard({
  index,
  position,
  children,
}: {
  index: number;
  position: MotionValue<number>;
  children: React.ReactNode;
}) {
  // -1: waiting below. 0: on top of the pile. 1 and up: that many cards deep.
  const depth = useTransform(position, (value) => (index === 0 ? value : Math.max(-1, value - index)));
  const lean = index % 2 ? 1 : -1;
  const y = useTransform(depth, [-1, 0, 4], ["170%", "0%", "-22%"]);
  const rotateX = useTransform(depth, [-1, 0, 1, 4], [-32, 0, 7, 12]);
  const rotateZ = useTransform(depth, [-1, 0], [lean * 7, 0]);
  const scale = useTransform(depth, [0, 4], [1, 0.8]);
  // Cards still waiting stay out of sight, also on very tall screens.
  const opacity = useTransform(depth, [-1, -0.8], [0, 1]);
  const shade = useTransform(depth, [0, 1, 4], [0, 0.28, 0.6]);

  return (
    <motion.li
      className="absolute inset-0 origin-top overflow-hidden rounded-3xl will-change-transform"
      style={{ y, rotateX, rotateZ, scale, opacity: index === 0 ? 1 : opacity }}
    >
      {children}
      <motion.span aria-hidden className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: shade }} />
    </motion.li>
  );
}
