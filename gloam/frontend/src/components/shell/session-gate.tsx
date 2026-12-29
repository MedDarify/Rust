"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Sky } from "@/components/three/sky";
import { Failed } from "@/components/shared/bits";
import { useNow } from "@/lib/hooks";
import { statusOf } from "@/lib/problem";
import { hourOfSky } from "@/lib/sky";
import { hourOf, setZone } from "@/lib/time";
import { useStoreDispatch } from "@/store";
import { api } from "@/store/api";
import { LogoMark } from "./logo";

/** The sky of the person who is signed in: the real hour of the workspace, or the one they picked. */
function MySky() {
  const { data: me } = api.useMeQuery();
  const now = useNow();
  if (!me || !now) return <Sky hour={19} />;
  const half = Math.floor(now / 1_800_000) % 2 ? 0.5 : 0;
  return <Sky hour={hourOfSky(me.prefs.sky, hourOf(now) + half)} />;
}

/** Lets signed-in people through and sends the others to the sign-in page. */
export function SessionGate({ children }: { children: React.ReactNode }) {
  const me = api.useMeQuery();
  const router = useRouter();
  const path = usePathname();
  const dispatch = useStoreDispatch();
  const out = statusOf(me.error) === 401;
  const accent = me.data?.prefs.accent;
  const first = me.data && !me.data.prefs.welcomed && path !== "/app/welcome";
  useEffect(() => {
    if (!out) return;
    // Nothing of the last person may stay in memory.
    dispatch(api.util.resetApiState());
    router.replace(path === "/app" ? "/login" : `/login?next=${encodeURIComponent(path)}`);
  }, [out, path, router, dispatch]);
  useEffect(() => {
    if (first) router.replace("/app/welcome");
  }, [first, router]);
  useEffect(() => {
    if (accent) document.documentElement.dataset.accent = accent;
    return () => void delete document.documentElement.dataset.accent;
  }, [accent]);
  if (me.data) setZone(me.data.workspace.timezone, me.data.workspace.offset);
  return (
    <>
      <MySky />
      {me.data && !out && !first ? children : me.error && !out ? (
        <div className="mx-auto max-w-lg p-6 pt-24"><Failed error={me.error} retry={me.refetch} /></div>
      ) : (
        <div role="status" className="grid min-h-dvh place-items-center"><LogoMark className="size-12 animate-pulse" /><span className="sr-only">Loading</span></div>
      )}
    </>
  );
}
