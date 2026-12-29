"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Failed, Loading } from "@/components/shared/bits";
import { errorOf, otherError, PickField, SubmitButton, TextField, useForm } from "@/components/shared/form";
import { safePath } from "@/lib/format";
import { ROLES } from "@/lib/names";
import { useStoreDispatch } from "@/store";
import { api } from "@/store/api";

const Head = ({ title, children }: { title: string; children?: React.ReactNode }) => <header className="mb-6"><h1 className="display text-[2rem]">{title}</h1>{children && <p className="mt-2 text-soft">{children}</p>}</header>;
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

const PEOPLE = [["mira@gloam.test", "Mira, admin"], ["ada@gloam.test", "Ada, member"], ["sam@gloam.test", "Sam, first day"]] as const;

export function LoginForm() {
  const next = useSearchParams().get("next");
  const enter = useEnter();
  const router = useRouter();
  const { data: state } = api.useStartQuery();
  const [login, { isLoading, error }] = api.useLoginMutation();
  const { values, text, set } = useForm({ email: "", password: "" });
  useEffect(() => {
    if (state && !state.ready) router.replace("/start");
  }, [state, router]);
  return (
    <form noValidate className="grid gap-4" onSubmit={async (e) => {
      e.preventDefault();
      if ("data" in (await login(values))) enter(safePath(next));
    }}>
      <Head title="Sign in">{state?.workspace ? `To ${state.workspace}` : "To your workspace"}</Head>
      <TextField label="Email" type="email" autoComplete="username" autoFocus error={errorOf(error, "email")} {...text("email")} />
      <TextField label="Password" type="password" name="password" autoComplete="current-password" error={errorOf(error, "password")} {...text("password")} />
      <Wrong>{otherError(error, ["email", "password"])}</Wrong>
      <SubmitButton busy={isLoading} className="mt-1 w-full">Sign in</SubmitButton>
      {state?.sample && (
        <div className="mt-2 rounded-2xl bg-well/70 p-4 text-[0.8125rem]">
          <p className="text-soft">This workspace has sample data. Pick a person to fill the form. The password is gloam-demo, unless you changed it in the .env file.</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">{PEOPLE.map(([email, name]) => <button key={email} type="button" onClick={() => (set("email", email), set("password", "gloam-demo"))} className="ring-focus h-8 rounded-full border bg-sheet/70 px-3 hover:bg-sheet">{name}</button>)}</div>
        </div>
      )}
    </form>
  );
}

export function StartForm() {
  const enter = useEnter();
  const router = useRouter();
  const { data: state } = api.useStartQuery();
  const [setup, { isLoading, error }] = api.useSetupMutation();
  const { values, text, set } = useForm({ workspace: "", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, name: "", email: "", password: "" });
  useEffect(() => {
    if (state?.ready) router.replace("/login");
  }, [state, router]);
  if (!state) return <Loading rows={1} />;
  const zones = [...new Set([values.timezone, ...Intl.supportedValuesOf("timeZone")])].sort().map((z) => ({ value: z, label: z.replaceAll("_", " ") }));
  return (
    <form noValidate className="grid gap-4" onSubmit={async (e) => {
      e.preventDefault();
      if ("data" in (await setup(values))) enter();
    }}>
      <Head title="Set up your workspace">You become its admin and can invite the others.</Head>
      <TextField label="Name of the workspace" autoFocus error={errorOf(error, "workspace")} {...text("workspace")} />
      <PickField label="Time zone" value={values.timezone} onChange={(z) => set("timezone", z)} options={zones} error={errorOf(error, "timezone")} />
      <TextField label="Your name" autoComplete="name" error={errorOf(error, "name")} {...text("name")} />
      <TextField label="Email" type="email" autoComplete="username" error={errorOf(error, "email")} {...text("email")} />
      <TextField label="Password" type="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(error, "password")} {...text("password")} />
      <Wrong>{otherError(error, ["workspace", "timezone", "name", "email", "password"])}</Wrong>
      <SubmitButton busy={isLoading} className="mt-1 w-full">Create the workspace</SubmitButton>
    </form>
  );
}

export function JoinForm({ token }: { token: string }) {
  const enter = useEnter();
  // Once used, the link is spent, and asking for it again would say so while the app opens.
  const [joined, setJoined] = useState(false);
  const invite = api.useInviteQuery(token, { skip: joined });
  const [join, { isLoading, error }] = api.useJoinMutation();
  const { values, text } = useForm({ name: "", password: "" });
  // Whoever opens an old link may have no account, so there is no way into the app here.
  if (invite.error && "status" in invite.error && invite.error.status === 404) return <Head title="This invitation is no longer open">Ask for a new link, or <Link href="/login" className="font-medium text-ink underline underline-offset-4">sign in</Link>.</Head>;
  if (invite.error) return <Failed error={invite.error} retry={invite.refetch} home={false} />;
  if (!invite.data) return <Loading rows={1} />;
  return (
    <form noValidate className="grid gap-4" onSubmit={async (e) => {
      e.preventDefault();
      if ("data" in (await join({ token, ...values }))) {
        setJoined(true);
        enter();
      }
    }}>
      <Head title={`Join ${invite.data.workspace}`}>{invite.data.invitedBy} invited you as {ROLES[invite.data.role].name.toLowerCase()}.</Head>
      <TextField label="Email" value={invite.data.email} readOnly autoComplete="username" className="opacity-80" />
      <TextField label="Your name" autoComplete="name" autoFocus error={errorOf(error, "name")} {...text("name")} />
      <TextField label="Choose a password" type="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(error, "password")} {...text("password")} />
      <Wrong>{otherError(error, ["name", "password"])}</Wrong>
      <SubmitButton busy={isLoading} className="mt-1 w-full">Join</SubmitButton>
    </form>
  );
}
