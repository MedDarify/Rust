"use client";

import { Failed, Loading } from "@/components/shared/bits";
import { LogList } from "@/components/shared/log-list";
import { api } from "@/store/api";

/** Who did what to one thing. */
export function History({ target }: { target: string }) {
  const { data, error, refetch } = api.useActivityQuery({ target });
  if (data) return <LogList lines={data.events.slice(0, 12)} empty="Nothing has happened here since the log began." />;
  return error ? <Failed error={error} retry={refetch} /> : <Loading rows={1} />;
}
