"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { LogoMark } from "@/components/art/logo";
import { Failed } from "@/components/shared/bits";
import { statusOf } from "@/lib/problem";
import { setZone } from "@/lib/time";
import { useStoreDispatch } from "@/store";
import { api } from "@/store/api";

/** Lets signed-in people through and sends the others to the sign-in page. */
export function SessionGate({ children }: { children: React.ReactNode }) {
  const me = api.useMeQuery();
  const router = useRouter();
  const path = usePathname();
  const dispatch = useStoreDispatch();
  const out = statusOf(me.error) === 401;
  useEffect(() => {
    if (!out) return;
    // Nothing of the last person may stay in memory.
    dispatch(api.util.resetApiState());
    router.replace(path === "/app" ? "/login" : `/login?next=${encodeURIComponent(path)}`);
  }, [out, path, router, dispatch]);
  if (me.data && !out) {
    setZone(me.data.network.timezone, me.data.network.offset);
    return <>{children}</>;
  }
  if (me.error && !out) return <div className="mx-auto max-w-lg p-6 pt-24"><Failed error={me.error} retry={me.refetch} /></div>;
  return <div role="status" className="grid min-h-dvh place-items-center"><LogoMark className="size-10 animate-pulse" /><span className="sr-only">Loading</span></div>;
}
