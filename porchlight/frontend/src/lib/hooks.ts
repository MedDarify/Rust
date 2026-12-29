"use client";

import { useReducedMotion } from "motion/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "@/store/api";

export const useMe = () => api.useMeQuery().data;
export const useOwner = () => useMe()?.user.role === "OWNER";

/** The value, after it has been left alone for a moment. */
export function useCalm<T>(value: T, ms = 250) {
  const [calm, setCalm] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setCalm(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return calm;
}

/** A filter that lives in the address, so a page can be shared and the back button works. */
export function useParam<T extends string = string>(name: string, start: NoInfer<T>, allowed?: readonly T[]) {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const found = params.get(name) as T | null;
  const value = found !== null && (!allowed || allowed.includes(found)) ? found : start;
  const set = useCallback(
    (next: T) => {
      const p = new URLSearchParams(window.location.search);
      if (next === start) p.delete(name);
      else p.set(name, next);
      const q = p.toString();
      router.replace(q ? `${path}?${q}` : path, { scroll: false });
    },
    [name, start, path, router],
  );
  return [value, set] as const;
}

/** A search box: what is typed, and the same text once typing stopped. The address keeps it too. */
export function useSearchText() {
  const [saved, save] = useParam<string>("q", "");
  const [typed, setTyped] = useState(saved);
  const calm = useCalm(typed.trim());
  useEffect(() => {
    if (calm !== saved) save(calm);
  }, [calm, saved, save]);
  return { typed, setTyped, calm };
}

const everyHalfMinute = (tell: () => void) => {
  const t = setInterval(tell, 30_000);
  return () => clearInterval(t);
};
/** The time now, moved on every half minute. */
export const useNow = () => useSyncExternalStore(everyHalfMinute, () => Math.floor(Date.now() / 30_000) * 30_000, () => 0);

/** True when a media query fits. False on the server. */
export function useMedia(query: string) {
  return useSyncExternalStore(
    useCallback((tell) => {
      const m = matchMedia(query);
      m.addEventListener("change", tell);
      return () => m.removeEventListener("change", tell);
    }, [query]),
    () => matchMedia(query).matches,
    () => false,
  );
}

/** A number that runs up to its value once. */
export function useCountUp(value: number, ms = 700) {
  const still = useReducedMotion();
  const [shown, setShown] = useState(value);
  const from = useRef(0);
  useEffect(() => {
    if (still) return;
    const start = performance.now();
    const first = from.current;
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / ms);
      const at = first + (value - first) * (1 - (1 - t) ** 3);
      from.current = at;
      setShown(at);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, ms, still]);
  return still ? value : shown;
}
