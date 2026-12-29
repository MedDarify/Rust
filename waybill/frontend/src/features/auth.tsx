"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Failed, Loading } from "@/components/shared/bits";
import { errorOf, otherError, SubmitButton, TextField, useForm } from "@/components/shared/form";
import { safePath } from "@/lib/format";
import { ROLES } from "@/lib/names";
import type { Role } from "@/lib/types";
import { useStoreDispatch } from "@/store";
import { api } from "@/store/api";

function Head({ title, children }: { title: string; children?: React.ReactNode }) {
  return <header className="mb-6"><h1 className="thin text-[2.75rem] leading-none">{title}</h1>{children && <p className="mt-3 text-soft">{children}</p>}</header>;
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

export function LoginForm() {
  const next = useSearchParams().get("next");
  const enter = useEnter();
  const router = useRouter();
  const { data: state } = api.useStartQuery();
  const [login, { isLoading, error }] = api.useLoginMutation();
  const { values, text } = useForm({ email: "", password: "" });
  useEffect(() => {
    if (state && !state.ready) router.replace("/start");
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
      <Head title="Sign in">To your dispatch desk</Head>
      <TextField label="Email" type="email" autoComplete="username" autoFocus error={errorOf(error, "email")} {...text("email")} />
      <TextField label="Password" type="password" name="password" autoComplete="current-password" error={errorOf(error, "password")} {...text("password")} />
      <Wrong>{otherError(error, ["email", "password"])}</Wrong>
      <SubmitButton busy={isLoading} className="mt-1 w-full">Sign in</SubmitButton>
    </form>
  );
}

export function StartForm() {
  const enter = useEnter();
  const router = useRouter();
  const { data: state } = api.useStartQuery();
  const [setup, { isLoading, error }] = api.useSetupMutation();
  const { values, text } = useForm({ company: "", city: "", name: "", email: "", password: "" });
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
        if ("data" in (await setup(values))) enter("/app/settings/people");
      }}
    >
      <Head title="Set up your company">You become the owner and can invite the others.</Head>
      <TextField label="Name of the company" autoFocus error={errorOf(error, "company")} {...text("company")} />
      <TextField label="Town" error={errorOf(error, "city")} {...text("city")} />
      <TextField label="Your name" autoComplete="name" error={errorOf(error, "name")} {...text("name")} />
      <TextField label="Email" type="email" autoComplete="username" error={errorOf(error, "email")} {...text("email")} />
      <TextField label="Password" type="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(error, "password")} {...text("password")} />
      <Wrong>{otherError(error, ["company", "city", "name", "email", "password"])}</Wrong>
      <SubmitButton busy={isLoading} className="mt-1 w-full">Create the company</SubmitButton>
    </form>
  );
}

export function JoinForm({ token }: { token: string }) {
  const enter = useEnter();
  const invite = api.useInviteQuery(token);
  const [join, { isLoading, error }] = api.useJoinMutation();
  const { values, text } = useForm({ name: "", password: "" });
  // Whoever opens an old link may have no account, so there is no way into the app here.
  if (invite.error && "status" in invite.error && invite.error.status === 404) return <Head title="This invitation is no longer open">Ask for a new link, or <Link href="/login" className="font-medium text-ink underline underline-offset-4">sign in</Link>.</Head>;
  if (invite.error) return <Failed error={invite.error} retry={invite.refetch} />;
  if (!invite.data) return <Loading rows={1} />;
  const { name, about } = ROLES[invite.data.role as Role];
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if ("data" in (await join({ token, ...values }))) enter();
      }}
    >
      <Head title="Join the desk">You are invited as {name.toLowerCase()}. {about}.</Head>
      <TextField label="Email" value={invite.data.email} readOnly autoComplete="username" className="opacity-80" />
      <TextField label="Your name" autoComplete="name" autoFocus error={errorOf(error, "name")} {...text("name")} />
      <TextField label="Choose a password" type="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(error, "password")} {...text("password")} />
      <Wrong>{otherError(error, ["name", "password"])}</Wrong>
      <SubmitButton busy={isLoading} className="mt-1 w-full">Join</SubmitButton>
    </form>
  );
}
