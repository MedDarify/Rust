"use client";

import { useSyncExternalStore } from "react";

/**
 * What a visitor already told us about their company: its name on the landing
 * page, its departments in sign-up. It stays in this browser tab until then.
 */
export interface DraftFloor {
  id: number;
  name: string;
}

export interface Draft {
  company: string;
  /** Top floor first. */
  floors: DraftFloor[];
}

export const MAX_FLOORS = 7;

export const BLANK: Draft = { company: "", floors: [{ id: 1, name: "" }] };

const KEY = "storey-draft";
const listeners = new Set<() => void>();
let saved: Draft | null | undefined;

function read(): Draft | null {
  if (saved === undefined) {
    try {
      const value = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Draft | null;
      saved = value && Array.isArray(value.floors) && value.floors.length ? value : null;
    } catch {
      saved = null;
    }
  }
  return saved;
}

function write(draft: Draft | null) {
  saved = draft;
  try {
    if (draft) sessionStorage.setItem(KEY, JSON.stringify(draft));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Storage can be off; it then lasts until the page is reloaded.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** What the visitor typed, or `fallback` while there is nothing. */
export function useDraft(fallback: Draft) {
  const own = useSyncExternalStore(subscribe, read, () => null);
  return { draft: own ?? fallback };
}

export const saveDraft = (draft: Draft) => write(draft);
export const clearDraft = () => write(null);

/** New departments go first; the sign-up form lists them from the bottom up. */
export function addFloor(draft: Draft): Draft {
  if (draft.floors.length >= MAX_FLOORS) return draft;
  const id = Math.max(0, ...draft.floors.map((floor) => floor.id)) + 1;
  return { ...draft, floors: [{ id, name: "" }, ...draft.floors] };
}

export function removeFloor(draft: Draft, id: number): Draft {
  if (draft.floors.length <= 1) return draft;
  return { ...draft, floors: draft.floors.filter((floor) => floor.id !== id) };
}

export function renameFloor(draft: Draft, id: number, name: string): Draft {
  return { ...draft, floors: draft.floors.map((floor) => (floor.id === id ? { ...floor, name } : floor)) };
}
