"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useSWRConfig } from "swr";

import { TextField } from "@/components/shared/Field";
import { Button } from "@/components/ui/button";
import { errorText } from "@/core/http";
import { auth } from "@/types/api";
import { text } from "@/utils/form";

/** Only pages of this app: never a link to somewhere else. */
function safeNext(next: string | null): string {
  return next && /^\/dashboard(?:[/?#]|$)/.test(next) ? next : "/dashboard";
}

export function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { mutate } = useSWRConfig();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await auth.login({ username: text(form, "username"), password: String(form.get("password")) });
      // Drops the "not signed in" answer so the dashboard asks again.
      await mutate("/api/auth/me", undefined, { revalidate: false });
      router.replace(safeNext(params.get("next")));
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <h1 className="font-display mb-3 text-5xl leading-none font-medium tracking-tight">Sign in</h1>
      <TextField label="Username or email" name="username" required autoComplete="username" autoCapitalize="none" autoFocus className="h-12" />
      <TextField label="Password" name="password" type="password" required autoComplete="current-password" className="h-12" />
      {error && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy} className="h-12">
        {busy ? "Signing in" : "Sign in"}
      </Button>
      <p className="text-sm text-muted-foreground">
        New here?{" "}
        <Link href="/sign-up" className="font-medium text-foreground underline underline-offset-4">
          Create your company
        </Link>
      </p>
    </form>
  );
}
