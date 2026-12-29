"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/** The value once it has been still for a moment, so typing doesn't ask the server on every key. */
export function useSettled<T>(value: T, ms = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

const WIDE = "(min-width: 1024px)";
const onWide = (f: () => void) => {
  const m = window.matchMedia(WIDE);
  m.addEventListener("change", f);
  return () => m.removeEventListener("change", f);
};
/** True when there is room for a list and its detail side by side. */
export const useWide = () => useSyncExternalStore(onWide, () => window.matchMedia(WIDE).matches, () => true);

export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
