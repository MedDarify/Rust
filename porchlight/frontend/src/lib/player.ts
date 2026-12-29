"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LineView } from "@/gen/views";

/** When each line begins and ends, in seconds. A line lasts until the next one begins. */
export type Spoken = { from: number; to: number; who: LineView["who"]; text: string };
export function spoken(lines: Pick<LineView, "who" | "text" | "second">[], seconds: number): Spoken[] {
  return lines.map((l, i) => ({ who: l.who, text: l.text, from: l.second, to: Math.max(l.second + 1, lines[i + 1]?.second ?? Math.max(seconds, l.second + 2 + l.text.length / 15)) }));
}
export const lengthOf = (lines: Spoken[]) => lines.at(-1)?.to ?? 0;
export const lineAt = (lines: Spoken[], at: number) => Math.max(0, lines.findLastIndex((l) => l.from <= at));

/** A wave that looks like the talk: loud where somebody speaks, higher for the caller, almost flat in between. */
export function peaksOf(lines: Spoken[], bars: number): number[] {
  const all = lengthOf(lines);
  let seed = lines.reduce((n, l) => (n * 31 + l.text.length) >>> 0, 7);
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  return Array.from({ length: bars }, (_, i) => {
    const r = random();
    const l = lines[lineAt(lines, ((i + 0.5) / bars) * all)];
    if (!l) return 0.1;
    const t = (((i + 0.5) / bars) * all - l.from) / (l.to - l.from);
    if (t > 0.9 || t < 0.02) return 0.08 + r * 0.06;
    return (l.who === "PERSON" ? 0.5 : 0.36) * (0.5 + r) * (0.75 + 0.25 * Math.sin(t * Math.PI)) + 0.12;
  });
}

const RATES = [1, 1.25, 1.5, 2] as const;
/**
 * Plays a conversation. There is no recording: the voices of this computer read the words. The clock follows the voice,
 * and where a computer has no voice, it simply runs.
 */
export function usePlayer(lines: Spoken[]) {
  const all = lengthOf(lines);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [rate, setRate] = useState<(typeof RATES)[number]>(1);
  const now = useRef(0);
  const run = useRef(0); // Counts up with every start, so an old voice can't move the clock.
  const frame = useRef(0);
  const put = useCallback((t: number) => {
    now.current = t;
    setAt(t);
  }, []);
  const hush = useCallback(() => {
    run.current++;
    cancelAnimationFrame(frame.current);
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }, []);
  const stop = useCallback(() => {
    hush();
    setPlaying(false);
  }, [hush]);

  const start = useCallback((from: number, speed: number) => {
    hush();
    const me = run.current;
    setPlaying(true);
    const voices = typeof speechSynthesis === "undefined" ? [] : speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
    const over = () => {
      put(all);
      setPlaying(false);
    };
    const line = (i: number, begin: number) => {
      const l = lines[i];
      if (me !== run.current) return;
      if (!l) return over();
      put(begin);
      const text = l.text.replace(/https?:\/\/\S+/g, "a link");
      const cut = Math.floor(((begin - l.from) / (l.to - l.from)) * text.length);
      const rest = cut > 0 ? text.slice(text.indexOf(" ", cut) + 1 || cut) : text;
      const guess = voices.length ? (rest.length / 14 / speed) * 1000 : ((l.to - begin) / speed) * 1000;
      const t0 = performance.now();
      // The clock moves evenly to the end of the line and waits there for the voice.
      const step = () => {
        if (me !== run.current) return;
        const t = Math.min(1, (performance.now() - t0) / guess);
        put(begin + (l.to - begin) * (voices.length ? t * 0.97 : t));
        if (t < 1) frame.current = requestAnimationFrame(step);
        else if (!voices.length) line(i + 1, lines[i + 1]?.from ?? all);
      };
      frame.current = requestAnimationFrame(step);
      if (!voices.length) return;
      const u = new SpeechSynthesisUtterance(rest || " ");
      const helper = l.who !== "PERSON";
      u.voice = voices[helper ? 0 : Math.min(1, voices.length - 1)];
      u.lang = u.voice.lang;
      u.pitch = helper ? 1.05 : 0.85;
      u.rate = speed;
      u.onend = u.onerror = () => {
        if (me !== run.current) return;
        cancelAnimationFrame(frame.current);
        line(i + 1, lines[i + 1]?.from ?? all);
      };
      speechSynthesis.speak(u);
    };
    line(lineAt(lines, from), from);
  }, [all, hush, lines, put]);

  const seek = useCallback((t: number) => {
    const next = Math.min(Math.max(0, t), all);
    if (playing) start(next, rate);
    else put(next);
  }, [all, playing, put, rate, start]);
  useEffect(() => hush, [hush]);
  return {
    playing,
    at: Math.min(at, all),
    all,
    rate,
    seek,
    toggle: () => (playing ? stop() : start(now.current >= all - 0.05 ? 0 : now.current, rate)),
    playFrom: (t: number) => start(t, rate),
    faster: () => {
      const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
      setRate(next);
      if (playing) start(now.current, next);
    },
  };
}
export type Player = ReturnType<typeof usePlayer>;
