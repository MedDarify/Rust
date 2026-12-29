"use client";

import Link from "next/link";
import { Failed, Loading } from "@/components/shared/bits";
import { Logo } from "@/components/shell/logo";
import { LocalSky } from "@/components/shell/outside";
import { date } from "@/lib/time";
import { api } from "@/store/api";
import { Answer, Question } from "./chat/answer";

/** A chat someone shared by link. Without an account it can only be read. */
export function Shared({ token }: { token: string }) {
  const { data, error, refetch } = api.useSharedQuery(token);
  return (
    <div className="mx-auto min-h-dvh max-w-4xl px-3 py-5 sm:px-6">
      <LocalSky />
      <header className="mb-5 flex items-center justify-between"><Link href="/" className="ring-focus rounded-lg"><Logo /></Link></header>
      <main className="glass rounded-3xl px-4 py-7 sm:px-10">
        {!data ? error ? <Failed error={error} retry={refetch} home={false} /> : <Loading /> : (
          <>
            <h1 className="display text-[1.75rem]">{data.title}</h1>
            <p className="mt-2 text-sm text-soft">Shared by {data.owner} from {data.workspace}, {date(data.updatedAt)}</p>
            <div className="mt-8 grid gap-7">{data.messages.map((m) => (m.role === "user" ? <Question key={m.id} text={m.text} files={m.files} /> : <Answer key={m.id} message={m} />))}</div>
          </>
        )}
      </main>
    </div>
  );
}
