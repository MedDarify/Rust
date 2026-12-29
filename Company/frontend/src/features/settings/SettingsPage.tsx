"use client";

import { useState } from "react";

import { TextAreaField, TextField } from "@/components/shared/Field";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { errorText } from "@/core/http";
import { useNotify } from "@/core/notify";
import { useSession } from "@/core/session";
import { useRefresh } from "@/core/use-api";
import { api, auth } from "@/types/api";
import { text } from "@/utils/form";

export function SettingsPage() {
  const { session, can } = useSession();
  const { employee, company } = session;
  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Settings" />
      <Section
        title="Your profile"
        description="Your job title, department and salary are changed by the people who manage them."
        submitLabel="Save profile"
        successMessage="Profile saved"
        onSubmit={(form) =>
          auth.updateProfile({
            firstname: text(form, "firstname"),
            lastname: text(form, "lastname"),
            email: text(form, "email"),
            phone: text(form, "phone"),
          })
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="First name" name="firstname" required maxLength={80} autoComplete="given-name" defaultValue={employee.firstname} />
          <TextField label="Last name" name="lastname" required maxLength={80} autoComplete="family-name" defaultValue={employee.lastname} />
          <TextField label="Email" name="email" type="email" required maxLength={254} autoComplete="email" defaultValue={employee.email} />
          <TextField label="Phone" name="phone" type="tel" maxLength={40} autoComplete="tel" defaultValue={employee.phone} />
        </div>
      </Section>
      <Section
        title="Password"
        description="Changing it signs you out everywhere else."
        submitLabel="Change password"
        successMessage="Password changed"
        resetAfter
        onSubmit={async (form) => {
          const next = String(form.get("new"));
          if (next !== String(form.get("repeat"))) throw new Error("The new passwords don't match.");
          await auth.changePassword(String(form.get("current")), next);
        }}
      >
        <input type="text" name="username" autoComplete="username" defaultValue={employee.username} hidden readOnly />
        <TextField label="Current password" name="current" type="password" required autoComplete="current-password" />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="New password" name="new" type="password" required minLength={8} maxLength={128} autoComplete="new-password" hint="At least 8 characters." />
          <TextField label="New password again" name="repeat" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
        </div>
      </Section>
      {can("manage_company") && (
        <Section
          title="Company"
          description="How your company appears to everyone in it."
          submitLabel="Save company"
          successMessage="Company saved"
          onSubmit={(form) =>
            api.companies.update(company.id, { name: text(form, "name"), description: text(form, "description") })
          }
        >
          <TextField label="Name" name="name" required maxLength={120} defaultValue={company.name} />
          <TextAreaField label="What it does" name="description" maxLength={1000} defaultValue={company.description} />
        </Section>
      )}
    </div>
  );
}

function Section({
  title,
  description,
  submitLabel,
  successMessage,
  onSubmit,
  resetAfter,
  children,
}: {
  title: string;
  description: string;
  submitLabel: string;
  successMessage: string;
  onSubmit: (form: FormData) => Promise<unknown>;
  resetAfter?: boolean;
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const notify = useNotify();
  const refresh = useRefresh();

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const element = event.currentTarget;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(new FormData(element));
      if (resetAfter) element.reset();
      notify.success(successMessage);
      void refresh();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={title} className="grid gap-x-10 gap-y-4 rounded-2xl bg-card p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <div>
        <h2 className="font-display text-xl font-medium">{title}</h2>
        <p className="mt-1 max-w-xs text-sm text-muted-foreground">{description}</p>
      </div>
      <form onSubmit={submit} className="flex max-w-2xl flex-col gap-4">
        {children}
        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy} className="self-start">
          {busy ? "Saving" : submitLabel}
        </Button>
      </form>
    </section>
  );
}
