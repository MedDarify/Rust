import type { Metadata } from "next";

import { AuthShell } from "@/features/auth/AuthShell";
import { CompanyPreview } from "@/features/auth/CompanyPreview";
import { SignUpForm } from "@/features/auth/SignUpForm";

export const metadata: Metadata = { title: "Create your company" };

export default function Page() {
  return (
    <AuthShell title="Your company takes shape as you type." aside={<CompanyPreview />}>
      <SignUpForm />
    </AuthShell>
  );
}
