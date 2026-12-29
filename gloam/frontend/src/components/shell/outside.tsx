"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { Logo } from "@/components/shell/logo";
import { Picture } from "@/components/three/picture";
import { Sky } from "@/components/three/sky";
import type { Recipe } from "@/gen/views";
import { useNow } from "@/lib/hooks";

/** The hour on this computer, for pages without a workspace. */
export function useLocalHour() {
  const now = useNow();
  if (!now) return 19;
  const d = new Date(now);
  return d.getHours() + (d.getMinutes() < 30 ? 0 : 0.5);
}
export function LocalSky() {
  return <Sky hour={useLocalHour()} />;
}
const VIEW: Recipe = { seed: 4711, form: "HORIZON", colors: ["#f7b49a", "#ffd9a0", "#b9a6ee", "#5d6fd0", "#fff1e2"], light: 0.6, soft: 0.6, grain: 0.18, count: 4, ratio: "3:4", prompt: "An evening sky over the sea" };

/** Sign in, set up and join: a form beside a window. */
export function Doorway({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center px-3 py-6 sm:p-8">
      <LocalSky />
      <motion.main initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 180, damping: 24 }} className="glass-strong grid w-full max-w-[58rem] overflow-hidden rounded-[2rem] p-2.5 md:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col p-5 sm:p-8"><Link href="/" className="ring-focus mb-10 w-fit rounded-lg"><Logo /></Link>{children}</div>
        <div className="relative hidden min-h-[34rem] overflow-hidden rounded-3xl md:block"><Picture recipe={VIEW} size={1000} fill className="absolute inset-0" /><p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-6 pt-20 text-sm text-white">Drawn by Gloam from the words “{VIEW.prompt.toLowerCase()}”.</p></div>
      </motion.main>
    </div>
  );
}
