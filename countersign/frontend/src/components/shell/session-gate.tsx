"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { LogoMark } from "@/components/art/logo";
import { Failed } from "@/components/shared/bits";
import { ApiError } from "@/lib/api";
import { useMe } from "@/lib/queries";

/** Lets signed-in people through and sends the others to the sign-in page. */
export function SessionGate({ children, setup }: { children: React.ReactNode; setup?: boolean }) {
  const me = useMe();
  const router = useRouter();
  const path = usePathname();
  const out = me.error instanceof ApiError && me.error.status === 401;
  const wrongPlace = !!me.data && me.data.store.onboarded === !!setup;
  useEffect(() => {
    if (out) router.replace(`/login?next=${encodeURIComponent(path)}`);
    else if (wrongPlace) router.replace(setup ? "/app" : "/onboarding");
  }, [out, wrongPlace, setup, path, router]);
  if (me.data && !wrongPlace && !out) return <>{children}</>;
  if (me.error && !out) return <div className="mx-auto max-w-lg p-6 pt-24"><Failed error={me.error} retry={() => me.refetch()} /></div>;
  return <div role="status" className="grid min-h-dvh place-items-center"><LogoMark className="size-10 animate-pulse" /><span className="sr-only">Loading</span></div>;
}
