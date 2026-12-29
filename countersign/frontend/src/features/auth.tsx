"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/shared/bits";
import { errorOf, otherError, SubmitButton, TextField, useForm } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { ROLES } from "@/lib/names";
import { useSend } from "@/lib/queries";
import type { Role } from "@/lib/types";

function Head({ title, children }: { title: string; children?: React.ReactNode }) {
  return <header className="mb-6"><h1 className="wide text-3xl font-semibold">{title}</h1>{children && <p className="mt-2 text-soft">{children}</p>}</header>;
}

function Problem({ text }: { text?: string }) {
  return text ? <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad-ink">{text}</p> : null;
}

/** Only pages of this app, never another website. */
const safe = (next: string | null) => (next && /^\/app(\/|\?|$)/.test(next) ? next : "/app");

/** Goes into the app with nothing left in memory from someone who was signed in before. */
function useEnter() {
  const client = useQueryClient();
  const router = useRouter();
  return (to: string) => { client.clear(); router.replace(to); };
}

export function LoginPage() {
  return <Suspense><Login /></Suspense>;
}

function Login() {
  const next = useSearchParams().get("next");
  const enter = useEnter();
  const send = useSend({ quiet: true });
  const f = useForm({ email: "", password: "" });
  return (
    <>
      <Head title="Sign in" />
      <form noValidate className="grid gap-4" onSubmit={(e) => { e.preventDefault(); send.mutate({ path: "/auth/login", body: f.values }, { onSuccess: () => enter(safe(next)) }); }}>
        <TextField label="Email" type="email" name="email" autoComplete="email" autoFocus error={errorOf(send.error, "email")} {...f.text("email")} />
        <TextField label="Password" type="password" name="password" autoComplete="current-password" error={errorOf(send.error, "password")} {...f.text("password")} />
        <Problem text={otherError(send.error, ["email", "password"])} />
        <SubmitButton busy={send.isPending} className="mt-2 h-10">Sign in</SubmitButton>
      </form>
      <p className="mt-6 text-sm text-soft">New here? <Link href="/signup" className="font-medium text-brand underline underline-offset-4">Open a store</Link></p>
    </>
  );
}

export function SignupPage() {
  const enter = useEnter();
  const send = useSend({ quiet: true });
  const f = useForm({ name: "", store: "", email: "", password: "" });
  const fields = ["name", "store", "email", "password"];
  return (
    <>
      <Head title="Open a store">Four short steps after this one, and your agents start checking.</Head>
      <form noValidate className="grid gap-4" onSubmit={(e) => { e.preventDefault(); send.mutate({ path: "/auth/signup", body: f.values }, { onSuccess: () => enter("/onboarding") }); }}>
        <TextField label="Your name" name="name" autoComplete="name" autoFocus error={errorOf(send.error, "name")} {...f.text("name")} />
        <TextField label="Store name" name="store" autoComplete="organization" error={errorOf(send.error, "store")} {...f.text("store")} />
        <TextField label="Email" type="email" name="email" autoComplete="email" error={errorOf(send.error, "email")} {...f.text("email")} />
        <TextField label="Password" type="password" name="password" autoComplete="new-password" hint="At least 8 characters" error={errorOf(send.error, "password")} {...f.text("password")} />
        <Problem text={otherError(send.error, fields)} />
        <SubmitButton busy={send.isPending} className="mt-2 h-10">Open store</SubmitButton>
      </form>
      <p className="mt-6 text-sm text-soft">Have an account? <Link href="/login" className="font-medium text-brand underline underline-offset-4">Sign in</Link></p>
    </>
  );
}

export function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const enter = useEnter();
  const q = useQuery({ queryKey: ["invite", token], queryFn: () => api<{ email: string; role: Role; store: string; invited_by: string; has_account: boolean }>(`/auth/invite/${token}`) });
  const send = useSend({ quiet: true });
  const f = useForm({ name: "", password: "" });
  if (q.error) return <><Head title="This invite doesn't work">{q.error.message}</Head><Button size="lg" nativeButton={false} render={<Link href="/login" />}>Sign in</Button></>;
  const i = q.data;
  if (!i) return <Loading rows={2} />;
  return (
    <>
      <Head title={`Join ${i.store}`}>{i.invited_by} asked you to join as {ROLES[i.role].name.toLowerCase()}. {ROLES[i.role].about}.</Head>
      <form noValidate className="grid gap-4" onSubmit={(e) => { e.preventDefault(); send.mutate({ path: `/auth/invite/${token}`, body: f.values }, { onSuccess: () => enter("/app") }); }}>
        <TextField label="Email" name="email" autoComplete="username" value={i.email} readOnly />
        {!i.has_account && <TextField label="Your name" name="name" autoComplete="name" autoFocus error={errorOf(send.error, "name")} {...f.text("name")} />}
        <TextField label={i.has_account ? "Password of your account" : "Choose a password"} type="password" name="password" autoComplete={i.has_account ? "current-password" : "new-password"} hint={i.has_account ? undefined : "At least 8 characters"} error={errorOf(send.error, "password")} {...f.text("password")} />
        <Problem text={otherError(send.error, ["name", "password"])} />
        <SubmitButton busy={send.isPending} className="mt-2 h-10">Join store</SubmitButton>
      </form>
    </>
  );
}
