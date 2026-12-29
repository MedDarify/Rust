"use client";

import { Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useSWRConfig } from "swr";

import { TextField } from "@/components/shared/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addFloor, BLANK, clearDraft, MAX_FLOORS, removeFloor, renameFloor, saveDraft, useDraft } from "@/core/draft";
import { errorText } from "@/core/http";
import { cn } from "@/lib/utils";
import { auth } from "@/types/api";
import { optional, text } from "@/utils/form";

/**
 * Two steps in one form: the company first, then the admin account. Name and
 * departments start from the building drawn on the landing page.
 */
export function SignUpForm() {
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const { draft } = useDraft(BLANK);
  // From the ground up: the first department stays first while others are added on top.
  const departments = [...draft.floors].reverse();
  const [step, setStep] = useState<1 | 2>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const company = useRef<HTMLFieldSetElement>(null);
  const account = useRef<HTMLFieldSetElement>(null);

  const goTo = (next: 1 | 2) => {
    setError(null);
    setStep(next);
    // After the step is on screen, put the cursor in its first field.
    requestAnimationFrame(() => (next === 1 ? company : account).current?.querySelector("input")?.focus());
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step === 1) return goTo(2);
    const [department, ...others] = departments.map((floor) => floor.name.trim()).filter(Boolean);

    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await auth.register({
        company_name: text(form, "company_name"),
        company_description: optional(form, "company_description"),
        building_name: text(form, "building_name"),
        building_address: optional(form, "building_address"),
        department_name: department ?? "",
        more_departments: others,
        firstname: text(form, "firstname"),
        lastname: text(form, "lastname"),
        username: text(form, "username"),
        email: text(form, "email"),
        phone: optional(form, "phone"),
        age: Number(text(form, "age")),
        password: String(form.get("password")),
      });
      clearDraft();
      await mutate("/api/auth/me", undefined, { revalidate: false });
      router.replace("/dashboard");
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  };

  // Fields of the step that is not showing must not block the browser's checks.
  const required = (forStep: 1 | 2) => step >= forStep;

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-5xl leading-none font-medium tracking-tight">
          {step === 1 ? "Create your company" : "Create your account"}
        </h1>
        <p className="mt-4 text-sm text-muted-foreground">
          {step === 1 ? "Step 1 of 2: the company and its first building." : "Step 2 of 2: you will be its admin."}
        </p>
      </div>

      <fieldset ref={company} aria-label="Company" className={cn("flex flex-col gap-4", step !== 1 && "hidden")}>
        <TextField label="Company name" name="company_name" required maxLength={120} autoComplete="organization" autoFocus
          value={draft.company}
          onChange={(event) => saveDraft({ ...draft, company: event.target.value })}
        />
        <TextField label="What it does" name="company_description" maxLength={1000} hint="Optional." />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="First building" name="building_name" required maxLength={120} placeholder="Head office" />
          <TextField label="Its address" name="building_address" maxLength={300} autoComplete="street-address" hint="Optional." />
        </div>
        <div role="group" aria-labelledby="departments" className="flex flex-col gap-2">
          <p id="departments" className="text-sm leading-none font-medium">
            Departments in it
          </p>
          {departments.map((floor, index) => (
            <div key={floor.id} className="flex gap-2">
              <Input
                aria-label={`Department ${index + 1}`}
                required
                maxLength={120}
                placeholder={index === 0 ? "Operations" : "Another department"}
                value={floor.name}
                onChange={(event) => saveDraft(renameFloor(draft, floor.id, event.target.value))}
                
              />
              {draft.floors.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-lg"
                  aria-label={`Remove ${floor.name || `department ${index + 1}`}`}
                  onClick={() => saveDraft(removeFloor(draft, floor.id))}
                >
                  <X />
                </Button>
              )}
            </div>
          ))}
          {draft.floors.length < MAX_FLOORS && (
            <Button type="button" variant="outline" className="self-start" onClick={() => saveDraft(addFloor(draft))}>
              <Plus /> Add a department
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            {draft.floors.length > 1 ? "You'll belong to the first one. " : ""}All of this can change later.
          </p>
        </div>
      </fieldset>

      <fieldset ref={account} aria-label="Account" className={cn("flex flex-col gap-4", step !== 2 && "hidden")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="First name" name="firstname" required={required(2)} maxLength={80} autoComplete="given-name" />
          <TextField label="Last name" name="lastname" required={required(2)} maxLength={80} autoComplete="family-name" />
          <TextField label="Email" name="email" type="email" required={required(2)} maxLength={254} autoComplete="email" />
          <TextField label="Phone" name="phone" type="tel" maxLength={40} autoComplete="tel" hint="Optional." />
          <TextField label="Username" name="username" required={required(2)} minLength={3} maxLength={40} autoComplete="username" autoCapitalize="none" />
          <TextField label="Age" name="age" type="number" required={required(2)} min={16} max={100} />
        </div>
        <TextField
          label="Password"
          name="password"
          type="password"
          required={required(2)}
          minLength={8}
          maxLength={128}
          autoComplete="new-password"
          hint="At least 8 characters."
        />
      </fieldset>

      {error && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        {step === 2 && (
          <Button type="button" variant="outline" disabled={busy} className="h-12 px-5" onClick={() => goTo(1)}>
            Back
          </Button>
        )}
        <Button type="submit" disabled={busy} className="h-12 flex-1">
          {step === 1 ? "Continue" : busy ? "Creating your company" : "Create company"}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/sign-in" className="font-medium text-foreground underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </form>
  );
}
