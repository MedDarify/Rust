"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { cn } from "cn";
import { Failed, Loading, PersonMark } from "@/components/shared/bits";
import { errorOf, otherError, SubmitButton, TextField, useForm } from "@/components/shared/form";
import { safePath } from "@/lib/format";
import { ROLES } from "@/lib/names";
import type { Role } from "@/lib/types";
import { useStoreDispatch } from "@/store";
import { api } from "@/store/api";

function Head({ title, children }: { title: string; children?: React.ReactNode }) {
  return <header className="mb-6"><h1 className="say text-4xl">{title}</h1>{children && <p className="mt-2 text-soft">{children}</p>}</header>;
}
const Wrong = ({ children }: { children?: string }) => (children ? <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad-ink">{children}</p> : null);

/** Opens the app with an empty cache, so nothing of an earlier visit is left. */
function useEnter() {
  const router = useRouter();
  const dispatch = useStoreDispatch();
  return (to = "/app") => {
    dispatch(api.util.resetApiState());
    router.replace(to);
  };
}

export function LoginForm() {
  const next = useSearchParams().get("next");
  const enter = useEnter();
  const router = useRouter();
  const { data: state } = api.useStateQuery();
  const [login, { isLoading, error }] = api.useLoginMutation();
  const { values, text, set } = useForm({ email: "", password: "" });
  useEffect(() => {
    if (state && !state.ready) router.replace("/setup");
  }, [state, router]);
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if ("data" in (await login(values))) enter(safePath(next));
      }}
    >
      <Head title="Sign in">{state?.organization ? `To ${state.organization}` : "To your practice"}</Head>
      <TextField label="Email" type="email" autoComplete="username" autoFocus error={errorOf(error, "email")} {...text("email")} />
      <TextField label="Password" type="password" name="password" autoComplete="current-password" error={errorOf(error, "password")} {...text("password")} />
      <Wrong>{otherError(error, ["email", "password"])}</Wrong>
      <SubmitButton busy={isLoading} className="mt-1 w-full">Sign in</SubmitButton>
      {state?.people.length ? (
        <div className="mt-3 border-t pt-5">
          <p className="text-sm text-soft">This is a sample practice with made-up people. Pick who you want to be. The password is <code className="rounded bg-well px-1 py-0.5 text-xs text-ink">DEMO_PASSWORD</code> in the file <code className="rounded bg-well px-1 py-0.5 text-xs text-ink">.env</code>.</p>
          <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {state.people.map((p) => (
              <li key={p.email}>
                <button type="button" aria-pressed={values.email === p.email} onClick={() => { set("email", p.email); document.querySelector<HTMLInputElement>("[name=password]")?.focus(); }} className={cn("ring-focus flex w-full items-center gap-2.5 rounded-lg border bg-sheet p-2 text-left text-sm", values.email === p.email ? "border-green bg-mint" : "hover:bg-muted")}>
                  <PersonMark name={p.name.replace("Dr. ", "")} className="size-8" /><span className="min-w-0"><span className="block truncate font-medium">{p.name}</span><span className="block truncate text-xs text-soft">{ROLES[p.role].name}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : <p className="text-center text-xs text-soft">No account? The owner of your practice can invite you.</p>}
    </form>
  );
}

export function SetupForm() {
  const enter = useEnter();
  const router = useRouter();
  const { data: state } = api.useStateQuery();
  const [setup, { isLoading, error }] = api.useSetupMutation();
  const { values, text } = useForm({ organization: "", name: "", email: "", password: "" });
  useEffect(() => {
    if (state?.ready) router.replace("/login");
  }, [state, router]);
  if (!state) return <Loading rows={1} />;
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if ("data" in (await setup({ ...values, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }))) enter("/app/settings/people");
      }}
    >
      <Head title="Set up your practice">You become the owner and can invite the others.</Head>
      <TextField label="Name of the practice" autoFocus error={errorOf(error, "organization")} {...text("organization")} />
      <TextField label="Your name" autoComplete="name" error={errorOf(error, "name")} {...text("name")} />
      <TextField label="Email" type="email" autoComplete="username" error={errorOf(error, "email")} {...text("email")} />
      <TextField label="Password" type="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(error, "password")} {...text("password")} />
      <Wrong>{otherError(error, ["organization", "name", "email", "password"])}</Wrong>
      <SubmitButton busy={isLoading} className="mt-1 w-full">Create the practice</SubmitButton>
    </form>
  );
}

export function InviteForm({ token }: { token: string }) {
  const enter = useEnter();
  const invite = api.useInviteQuery(token);
  const [accept, { isLoading, error }] = api.useAcceptMutation();
  const { values, text } = useForm({ name: "", password: "" });
  // Whoever opens an old link may have no account, so there is no way into the app here.
  if (invite.error && "status" in invite.error && invite.error.status === 404) return <Head title="This invitation is no longer open">Ask for a new link, or <Link href="/login" className="font-medium text-ink underline underline-offset-4">sign in</Link>.</Head>;
  if (invite.error) return <Failed error={invite.error} retry={invite.refetch} />;
  if (!invite.data) return <Loading rows={1} />;
  const { role, email, invitedBy, organization } = invite.data;
  const { name, about } = ROLES[role as Role];
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if ("data" in (await accept({ token, ...values }))) enter();
      }}
    >
      <Head title={`Join ${organization}`}>{invitedBy} invited you as {name.toLowerCase()}. {about}.</Head>
      <TextField label="Email" value={email} readOnly autoComplete="username" className="opacity-80" />
      <TextField label="Your name" autoComplete="name" autoFocus error={errorOf(error, "name")} {...text("name")} />
      <TextField label="Choose a password" type="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(error, "password")} {...text("password")} />
      <Wrong>{otherError(error, ["name", "password"])}</Wrong>
      <SubmitButton busy={isLoading} className="mt-1 w-full">Join</SubmitButton>
    </form>
  );
}
