"use client";

import { useSyncExternalStore } from "react";
import useSWR from "swr";

import type { Session } from "@/types/types";
import { request } from "./http";

const KEY = "storey-signed-in";

/** Remembers that this browser has signed in, so public pages know when to ask. */
export function rememberSignIn(signedIn: boolean) {
  try {
    if (signedIn) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // Storage can be off; public pages then keep offering "Sign in".
  }
}

function hint(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

/** On public pages: is the visitor already signed in? Asks the backend only when that is likely. */
export function useSignedIn(): boolean {
  const likely = useSyncExternalStore(() => () => {}, hint, () => false);
  const { data } = useSWR<Session>(likely ? "/api/auth/me" : null, request, { shouldRetryOnError: false });
  return !!data;
}
