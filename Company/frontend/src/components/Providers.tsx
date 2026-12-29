"use client";

import { MotionConfig } from "motion/react";

import { NotifyProvider } from "@/core/notify";

/** Respects the visitor's "reduce motion" setting for every animation. */
export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <NotifyProvider>{children}</NotifyProvider>
    </MotionConfig>
  );
}
