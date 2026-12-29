"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Loading } from "@/components/shared/bits";
import { Face } from "@/components/shared/face";
import { AreaField, errorOf, otherError, PickField, SubmitButton, TextField, useForm } from "@/components/shared/form";
import { Logo } from "@/components/shell/logo";
import { LazyPorch } from "@/components/three/lazy-porch";
import { safePath } from "@/lib/format";
import { zones } from "@/lib/zones";
import { useStoreDispatch } from "@/store";
import { api } from "@/store/api";

/** A form next to a porch. The light is on when somebody is home. */
export function Doorway({ on = true, title, note, children }: { on?: boolean; title: string; note: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto grid min-h-dvh max-w-[96rem] gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <main className="card flex flex-col p-4 sm:p-10">
        <Link href="/" className="ring-focus w-fit rounded-lg"><Logo on={on} /></Link>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 200, damping: 26 }} className="mx-auto my-auto grid w-full max-w-md gap-4 py-10">
          <header><h1 className="display text-[2rem]">{title}</h1><p className="mt-1 text-soft">{note}</p></header>
          {children}
        </motion.div>
      </main>
      <div className="night relative hidden overflow-hidden lg:block"><LazyPorch on={on} /></div>
    </div>
  );
}
const Wrong = ({ children }: { children?: string }) => (children ? <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad-ink">{children}</p> : null);

/** Opens the app with an empty cache, so nothing of an earlier visit is left. */
function useEnter() {
  const router = useRouter();
  const dispatch = useStoreDispatch();
  return (to = "/app") => {
    dispatch(api.util.resetApiState());
    router.replace(to);
  };
}

const PEOPLE = [
  { email: "nora@porchlight.test", name: "Nora", job: "Owner", face: { skin: 4, hair: 1, style: 0, shirt: 3, extra: 3, back: 1 } },
  { email: "tom@porchlight.test", name: "Tom", job: "Crew lead", face: { skin: 3, hair: 5, style: 7, shirt: 0, extra: 1, back: 1 } },
  { email: "lena@porchlight.test", name: "Lena", job: "Office", face: { skin: 3, hair: 2, style: 0, shirt: 4, extra: 2, back: 4 } },
];
export function Login() {
  const next = useSearchParams().get("next");
  const enter = useEnter();
  const router = useRouter();
  const { data: state } = api.useStartQuery();
  const [login, { isLoading, error, isSuccess }] = api.useLoginMutation();
  const { values, text, set } = useForm({ email: "", password: "" });
  const full = !!values.email && !!values.password;
  useEffect(() => {
    if (state && !state.ready) router.replace("/start");
  }, [state, router]);
  return (
    <Doorway on={full || isSuccess} title="Sign in" note={state?.shop ? `To ${state.shop}` : "To your shop"}>
      <form noValidate className="grid gap-4" onSubmit={async (e) => {
        e.preventDefault();
        if ("data" in (await login(values))) enter(safePath(next));
      }}>
        <TextField label="Email" type="email" autoComplete="username" autoFocus error={errorOf(error, "email")} {...text("email")} />
        <TextField label="Password" type="password" name="password" autoComplete="current-password" error={errorOf(error, "password")} {...text("password")} />
        <Wrong>{otherError(error, ["email", "password"])}</Wrong>
        <SubmitButton busy={isLoading} className="w-full">Sign in</SubmitButton>
      </form>
      {state?.sample && (
        <section className="grid gap-4 rounded-2xl bg-panel p-4 text-sm">
          <p className="text-soft">This is a sample shop. Pick somebody to fill in the form. The password is <span className="font-medium text-ink">porchlight-demo</span>, unless you changed it in the .env file.</p>
          <div className="grid grid-cols-3 gap-2">{PEOPLE.map((p) => <button key={p.email} type="button" onClick={() => (set("email", p.email), set("password", "porchlight-demo"))} className="card ring-focus grid justify-items-center gap-1 rounded-xl p-2.5 leading-tight hover:bg-moss-soft"><Face face={p.face} className="size-10" /><span className="mt-1 font-medium">{p.name}</span><span className="text-xs text-soft">{p.job}</span></button>)}</div>
        </section>
      )}
    </Doorway>
  );
}

/** The first page of a new shop. */
export function Start() {
  const enter = useEnter();
  const router = useRouter();
  const { data: state } = api.useStartQuery();
  const [setup, { isLoading, error }] = api.useSetupMutation();
  const [zone] = useState(() => (typeof window === "undefined" ? "UTC" : Intl.DateTimeFormat().resolvedOptions().timeZone));
  const { values, text, set } = useForm({ shop: "", timezone: zone, phone: "", about: "", name: "", email: "", password: "" });
  const e = (f: string) => errorOf(error, f);
  useEffect(() => {
    if (state?.ready) router.replace("/login");
  }, [state, router]);
  if (!state || state.ready) return <div className="p-4"><Loading rows={1} height="h-[calc(100dvh-2rem)]" /></div>;
  return (
    <Doorway on={!!values.shop} title="Open your shop" note="Your AI team starts as soon as you are done here.">
      <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={async (x) => {
        x.preventDefault();
        if ("data" in (await setup(values))) enter("/app/team");
      }}>
        <TextField label="Name of the shop" className="sm:col-span-2" autoFocus error={e("shop")} {...text("shop")} />
        <AreaField label="What do you do?" className="sm:col-span-2" hint="One sentence. Your AI team says it to customers." error={e("about")} {...text("about")} />
        <TextField label="Phone" type="tel" error={e("phone")} {...text("phone")} />
        <PickField label="Time zone" value={values.timezone} onChange={(z) => set("timezone", z)} options={zones(zone)} error={e("timezone")} />
        <TextField label="Your name" autoComplete="name" className="sm:col-span-2" error={e("name")} {...text("name")} />
        <TextField label="Email" type="email" autoComplete="username" error={e("email")} {...text("email")} />
        <TextField label="Password" type="password" autoComplete="new-password" hint="At least 8 characters" error={e("password")} {...text("password")} />
        <div className="empty:hidden sm:col-span-2"><Wrong>{otherError(error, Object.keys(values))}</Wrong></div>
        <SubmitButton busy={isLoading} className="w-full sm:col-span-2">Turn the light on</SubmitButton>
      </form>
    </Doorway>
  );
}
