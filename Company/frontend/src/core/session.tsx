"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import useSWR, { useSWRConfig } from "swr";

import { ErrorState } from "@/components/shared/States";
import LogoMark from "@/components/LogoMark";
import type { Session } from "@/types/types";
import { auth } from "@/types/api";
import { can, type Can } from "./access";
import { ApiError, request } from "./http";
import { rememberSignIn } from "./visitor";

interface SessionValue {
  session: Session;
  can: (action: Can) => boolean;
  /** Company a super admin is looking at; null means all of them. */
  companyId: string | null;
  setCompanyId: (id: string | null) => void;
  refresh: () => Promise<unknown>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

/** Loads who is signed in, or sends the visitor to the sign-in page. */
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { mutate: mutateAll } = useSWRConfig();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const { data, error, mutate } = useSWR<Session, ApiError>("/api/auth/me", request, {
    shouldRetryOnError: false,
  });
  const signedOut = error?.status === 401;

  const signedIn = data !== undefined;
  useEffect(() => {
    if (signedIn) rememberSignIn(true);
  }, [signedIn]);

  useEffect(() => {
    if (!signedOut) return;
    rememberSignIn(false);
    const here = window.location.pathname + window.location.search;
    router.replace(`/sign-in?next=${encodeURIComponent(here)}`);
  }, [signedOut, router]);

  const signOut = useCallback(async () => {
    await auth.logout();
    rememberSignIn(false);
    // Nothing from this account may stay cached for the next person.
    await mutateAll(() => true, undefined, { revalidate: false });
    router.replace("/sign-in");
  }, [mutateAll, router]);

  const value = useMemo<SessionValue | null>(
    () =>
      data
        ? {
            session: data,
            can: (action) => can(data, action),
            companyId: data.is_super ? companyId : null,
            setCompanyId,
            refresh: () => mutate(),
            signOut,
          }
        : null,
    [data, companyId, mutate, signOut],
  );

  if (value && !signedOut) {
    return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
  }
  return (
    <div className="grid min-h-svh place-items-center p-6">
      {error && !signedOut ? (
        <ErrorState error={error} onRetry={() => mutate()} />
      ) : (
        <p role="status" className="flex items-center gap-3 text-sm text-muted-foreground">
          <LogoMark className="size-6 animate-pulse text-foreground" />
          Opening your workspace
        </p>
      )}
    </div>
  );
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession needs a SessionProvider above it.");
  return value;
}
