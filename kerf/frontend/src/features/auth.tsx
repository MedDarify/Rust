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
  return <header className="mb-6"><h1 className="wide text-[1.75rem] leading-9 font-semibold">{title}</h1>{children && <p className="mt-1.5 text-sm text-soft">{children}</p>}</header>;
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
    if (state?.needed) router.replace("/setup");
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
      <Head title="Sign in">{state?.company ? `To ${state.company.name}` : "To your shop"}</Head>
      <TextField label="Email" type="email" autoComplete="username" autoFocus error={errorOf(error, "email")} {...text("email")} />
      <TextField label="Password" type="password" name="password" autoComplete="current-password" error={errorOf(error, "password")} {...text("password")} />
      <Wrong>{otherError(error, ["email", "password"])}</Wrong>
      <SubmitButton busy={isLoading} className="mt-1 w-full">Sign in</SubmitButton>
      {state?.people.length ? (
        <div className="mt-3 border-t pt-5">
          <p className="text-sm text-soft">This is a sample company. Pick who you want to be. The password is <code className="rounded bg-well px-1 py-0.5 text-xs text-ink">DEMO_PASSWORD</code> in the file <code className="rounded bg-well px-1 py-0.5 text-xs text-ink">.env</code>.</p>
          <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {state.people.map((p) => (
              <li key={p.email}>
                <button type="button" aria-pressed={values.email === p.email} onClick={() => { set("email", p.email); document.querySelector<HTMLInputElement>("[name=password]")?.focus(); }} className={cn("ring-focus flex w-full items-center gap-2.5 rounded-xl p-2 text-left text-sm", values.email === p.email ? "bg-brand-soft ring-1 ring-brand-line" : "bg-muted hover:bg-well")}>
                  <PersonMark name={p.name} className="size-8" /><span className="min-w-0"><span className="block truncate font-medium">{p.name}</span><span className="block truncate text-xs text-soft">{ROLES[p.role].name}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : <p className="text-center text-xs text-soft">No account? An admin of your shop can invite you.</p>}
    </form>
  );
}

export function SetupForm() {
  const enter = useEnter();
  const router = useRouter();
  const { data: state } = api.useStateQuery();
  const [setup, { isLoading, error }] = api.useSetupMutation();
  const { values, text } = useForm({ company: "", city: "", name: "", email: "", password: "" });
  useEffect(() => {
    if (state && !state.needed) router.replace("/login");
  }, [state, router]);
  if (!state) return <Loading rows={1} />;
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if ("data" in (await setup(values))) enter("/app/settings/people");
      }}
    >
      <Head title="Set up your shop">You become the first admin and can invite the others.</Head>
      <TextField label="Name of the company" autoFocus error={errorOf(error, "company")} {...text("company")} />
      <TextField label="City" error={errorOf(error, "city")} {...text("city")} />
      <TextField label="Your name" autoComplete="name" error={errorOf(error, "name")} {...text("name")} />
      <TextField label="Email" type="email" autoComplete="username" error={errorOf(error, "email")} {...text("email")} />
      <TextField label="Password" type="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(error, "password")} {...text("password")} />
      <Wrong>{otherError(error, ["company", "city", "name", "email", "password"])}</Wrong>
      <SubmitButton busy={isLoading} className="mt-1 w-full">Create the shop</SubmitButton>
    </form>
  );
}

export function InviteForm({ token }: { token: string }) {
  const enter = useEnter();
  const invite = api.useInviteQuery(token);
  const { data: state } = api.useStateQuery();
  const [accept, { isLoading, error }] = api.useAcceptMutation();
  const { values, text } = useForm({ name: "", password: "" });
  if (invite.error) return <><Failed error={invite.error} /><p className="mt-4 text-center text-sm text-soft">Ask for a new link, or <Link href="/login" className="font-medium text-ink underline underline-offset-4">sign in</Link>.</p></>;
  if (!invite.data) return <Loading rows={1} />;
  const { role, email, invitedBy } = invite.data;
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if ("data" in (await accept({ token, ...values }))) enter();
      }}
    >
      <Head title={`Join ${state?.company?.name ?? "the shop"}`}>{invitedBy} invited you as {ROLES[role as Role].name.toLowerCase()}. {ROLES[role as Role].about}.</Head>
      <TextField label="Email" value={email} readOnly autoComplete="username" className="opacity-80" />
      <TextField label="Your name" autoComplete="name" autoFocus error={errorOf(error, "name")} {...text("name")} />
      <TextField label="Choose a password" type="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(error, "password")} {...text("password")} />
      <Wrong>{otherError(error, ["name", "password"])}</Wrong>
      <SubmitButton busy={isLoading} className="mt-1 w-full">Join</SubmitButton>
    </form>
  );
}
