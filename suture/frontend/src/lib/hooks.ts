"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { allows, api } from "@/store/api";
import type { Area, Level } from "@/lib/types";

/** What the signed-in person may do. Hides what the server would refuse anyway. */
export function useCan() {
  const { data } = api.useMeQuery();
  return (area: Area, need: Level = "view") => allows(data?.can[area], need);
}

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
