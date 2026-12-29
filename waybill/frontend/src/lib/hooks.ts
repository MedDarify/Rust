"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { Right } from "@/lib/types";
import { api } from "@/store/api";

/** What the signed-in person may do. Hides what the server would refuse anyway. */
export function useCan() {
  const { data } = api.useMeQuery();
  return (right: Right) => !!data?.can.includes(right);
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

/** The towns our roads reach, for a pick-list. */
export function useTowns() {
  const { data } = api.useNetworkQuery();
  return (data?.places ?? []).map((p) => ({ value: p.name, label: p.name })).sort((a, b) => a.label.localeCompare(b.label));
}
/** One part of a list that came in whole. */
export function usePart<T>(rows: T[], size: number) {
  const [page, setPage] = useParam("page", "1");
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const n = Math.min(pages, Math.max(1, Number(page) || 1));
  return { rows: rows.slice((n - 1) * size, n * size), page: n, pages, setPage: (p: number) => setPage(String(p)) };
}
