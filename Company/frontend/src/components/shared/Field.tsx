import { useId } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface FieldProps {
  label: string;
  hint?: React.ReactNode;
  className?: string;
  children: (id: string, hintId: string | undefined) => React.ReactNode;
}

function Field({ label, hint, className, children }: FieldProps) {
  const id = useId();
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children(id, hint ? `${id}-hint` : undefined)}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

type Shared = Pick<FieldProps, "label" | "hint"> & { fieldClassName?: string };

export function TextField({
  label,
  hint,
  fieldClassName,
  ...props
}: Shared & React.ComponentProps<"input">) {
  return (
    <Field label={label} hint={hint} className={fieldClassName}>
      {(id, hintId) => <Input id={id} aria-describedby={hintId} {...props} className={props.className} />}
    </Field>
  );
}

export function TextAreaField({
  label,
  hint,
  fieldClassName,
  ...props
}: Shared & React.ComponentProps<"textarea">) {
  return (
    <Field label={label} hint={hint} className={fieldClassName}>
      {(id, hintId) => <Textarea id={id} aria-describedby={hintId} rows={3} {...props} />}
    </Field>
  );
}

/** The browser's own select: works with forms, keyboards and phones as is. */
export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "select h-10 w-full min-w-0 rounded-lg border border-input bg-card pl-3.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export function SelectField({
  label,
  hint,
  fieldClassName,
  ...props
}: Shared & React.ComponentProps<"select">) {
  return (
    <Field label={label} hint={hint} className={fieldClassName}>
      {(id, hintId) => <Select id={id} aria-describedby={hintId} {...props} />}
    </Field>
  );
}
