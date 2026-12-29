"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { Failed, Loading } from "@/components/shared/bits";
import { errorOf, otherError, PickField, SubmitButton, TextField, useForm } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { safePath } from "@/lib/format";
import { ROLES } from "@/lib/names";
import { useStoreDispatch } from "@/store";
import { api } from "@/store/api";

function Head({ title, children }: { title: string; children?: React.ReactNode }) {
  return <header className="mb-6"><h1 className="wide text-2xl font-semibold">{title}</h1>{children && <p className="mt-1.5 text-sm text-soft">{children}</p>}</header>;
}
const Wrong = ({ children }: { children?: string }) => children ? <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad-ink">{children}</p> : null;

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
      <Head title="Sign in">{state?.network ? `To ${state.network}` : "To your hospital network"}</Head>
      <TextField label="Email" type="email" autoComplete="username" autoFocus error={errorOf(error, "email")} {...text("email")} />
      <TextField label="Password" type="password" autoComplete="current-password" error={errorOf(error, "password")} {...text("password")} />
      <Wrong>{otherError(error, ["email", "password"])}</Wrong>
      <SubmitButton busy={isLoading} className="mt-2 w-full">Sign in</SubmitButton>
      {state?.samples.length ? (
        <div className="mt-2 border-t pt-5">
          <p className="text-sm text-soft">This is a sample hospital. Pick who you want to be. The password is <code className="rounded bg-well px-1 py-0.5 text-xs text-ink">DEMO_PASSWORD</code> in the file <code className="rounded bg-well px-1 py-0.5 text-xs text-ink">.env</code>.</p>
          <div className="mt-3 flex flex-wrap gap-1.5">{state.samples.map((s) => <Button key={s.email} type="button" variant={values.email === s.email ? "default" : "secondary"} aria-pressed={values.email === s.email} onClick={() => { set("email", s.email); document.querySelector<HTMLInputElement>("[name=password]")?.focus(); }}>{ROLES[s.role].name}</Button>)}</div>
        </div>
      ) : <p className="text-center text-xs text-soft">No account? An admin of the network can invite you.</p>}
    </form>
  );
}

const zones = () => {
  const list = Intl.supportedValuesOf("timeZone");
  return list.includes("UTC") ? list : ["UTC", ...list];
};
const never = () => () => {};

export function SetupForm() {
  const enter = useEnter();
  const router = useRouter();
  const { data: state } = api.useStateQuery();
  const [setup, { isLoading, error }] = api.useSetupMutation();
  const here = useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone, () => "UTC");
  const { values, text, set } = useForm({ network: "", timezone: "", location: "", name: "", email: "", password: "" });
  const zone = values.timezone || here;
  const fields = ["network", "timezone", "location", "name", "email", "password"];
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
        if ("data" in (await setup({ ...values, timezone: zone }))) enter("/app/settings/network");
      }}
    >
      <Head title="Set up your network">You become the first admin. Wards, doctors and colleagues come next.</Head>
      <TextField label="Name of the network" autoFocus error={errorOf(error, "network")} {...text("network")} />
      <TextField label="First hospital or clinic" error={errorOf(error, "location")} {...text("location")} />
      <PickField label="Time zone" hint="Every time in the app is shown on this clock." value={zone} onChange={(v) => set("timezone", v)} options={zones().map((z) => ({ value: z, label: z.replaceAll("_", " ") }))} error={errorOf(error, "timezone")} />
      <TextField label="Your name" autoComplete="name" error={errorOf(error, "name")} {...text("name")} />
      <TextField label="Email" type="email" autoComplete="username" error={errorOf(error, "email")} {...text("email")} />
      <TextField label="Password" type="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(error, "password")} {...text("password")} />
      <Wrong>{otherError(error, fields)}</Wrong>
      <SubmitButton busy={isLoading} className="mt-2 w-full">Create the network</SubmitButton>
    </form>
  );
}

export function InviteForm({ token }: { token: string }) {
  const enter = useEnter();
  const invite = api.useInviteQuery(token);
  const [accept, { isLoading, error }] = api.useAcceptMutation();
  const { values, text } = useForm({ name: "", password: "" });
  if (invite.error) return <><Failed error={invite.error} /><p className="mt-4 text-center text-sm text-soft">Ask for a new link, or <Link href="/login" className="font-medium text-ink underline underline-offset-4">sign in</Link>.</p></>;
  if (!invite.data) return <Loading rows={1} />;
  const { network, role, email, invitedBy } = invite.data;
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if ("data" in (await accept({ token, ...values }))) enter();
      }}
    >
      <Head title={`Join ${network}`}>{invitedBy} invited you as {ROLES[role].name.toLowerCase()}. {ROLES[role].about}.</Head>
      <TextField label="Email" value={email} readOnly autoComplete="username" className="opacity-80" />
      <TextField label="Your name" autoComplete="name" autoFocus error={errorOf(error, "name")} {...text("name")} />
      <TextField label="Choose a password" type="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(error, "password")} {...text("password")} />
      <Wrong>{otherError(error, ["name", "password"])}</Wrong>
      <SubmitButton busy={isLoading} className="mt-2 w-full">Join</SubmitButton>
    </form>
  );
}
