import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthShell, StageBars } from "@/features/auth/AuthShell";
import { SignInForm } from "@/features/auth/SignInForm";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  return (
    <AuthShell title="See what waits, what moves and what is done." aside={<StageBars />}>
      <Suspense>
        <SignInForm />
      </Suspense>
    </AuthShell>
  );
}
