"use client";

import { Loader2 } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";

/** Text of an error, when it belongs to this field. */
export const errorOf = (error: Error | null | undefined, field: string) => (error instanceof ApiError && error.field === field ? error.message : undefined);
/** Text of an error that belongs to none of these fields. */
export const otherError = (error: Error | null | undefined, fields: string[]) => (error && !(error instanceof ApiError && error.field && fields.includes(error.field)) ? error.message : undefined);

type FieldProps = { label: string; hint?: React.ReactNode; error?: string; className?: string };

function Shell({ label, hint, error, className, id, children }: FieldProps & { id: string; children: React.ReactNode }) {
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? <p id={`${id}-note`} role="alert" className="text-sm text-destructive">{error}</p> : hint && <p id={`${id}-note`} className="text-xs text-soft">{hint}</p>}
    </div>
  );
}

export function TextField({ label, hint, error, className, before, after, ...props }: FieldProps & { before?: string; after?: string } & React.ComponentProps<typeof Input>) {
  const id = useId();
  return (
    <Shell {...{ label, hint, error, className, id }}>
      <div className="relative">
        {before && <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-soft">{before}</span>}
        <Input id={id} aria-invalid={!!error} aria-describedby={error || hint ? `${id}-note` : undefined} className={cn("h-10 bg-sheet", before && "pl-7", after && "pr-14")} {...props} />
        {after && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-soft">{after}</span>}
      </div>
    </Shell>
  );
}

export function AreaField({ label, hint, error, className, ...props }: FieldProps & React.ComponentProps<typeof Textarea>) {
  const id = useId();
  return (
    <Shell {...{ label, hint, error, className, id }}>
      <Textarea id={id} aria-invalid={!!error} aria-describedby={error || hint ? `${id}-note` : undefined} className="min-h-24 bg-sheet" {...props} />
    </Shell>
  );
}

export function PickField({ label, hint, error, className, value, onChange, options }: FieldProps & { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  const id = useId();
  return (
    <Shell {...{ label, hint, error, className, id }}>
      <Select value={value || null} onValueChange={(v) => onChange(String(v ?? ""))} items={options}>
        <SelectTrigger id={id} aria-invalid={!!error} className="h-10! w-full bg-sheet"><SelectValue placeholder="Pick one" /></SelectTrigger>
        <SelectContent>{options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
      </Select>
    </Shell>
  );
}

export function SwitchField({ label, hint, checked, onChange, disabled }: { label: string; hint?: React.ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-6">
      <div>
        <Label htmlFor={id}>{label}</Label>
        {hint && <p className="mt-1 text-sm text-soft">{hint}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </div>
  );
}

export function SubmitButton({ busy, children, ...props }: { busy: boolean } & React.ComponentProps<typeof Button>) {
  return <Button type="submit" size="lg" disabled={busy} {...props}>{busy && <Loader2 className="animate-spin" />}{children}</Button>;
}

/** A dialog with a form. `last` is for a closing step with nothing to cancel. Its content starts fresh each time it opens. */
export function FormDialog({ open, onClose, title, note, submit, busy, error, onSubmit, danger, wide, last, children }: { open: boolean; onClose: () => void; title: string; note?: React.ReactNode; submit: string; busy: boolean; error?: string; onSubmit: () => void; danger?: boolean; wide?: boolean; last?: boolean; children?: React.ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn("max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto p-0", wide ? "sm:max-w-2xl" : "sm:max-w-md")}>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <DialogHeader className="p-5 pr-12 pb-4">
            <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
            {note && <DialogDescription>{note}</DialogDescription>}
          </DialogHeader>
          {children && <div className="grid gap-4 px-5 pb-5">{children}</div>}
          {error && <p role="alert" className="mx-5 mb-4 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad-ink">{error}</p>}
          <div className="sticky bottom-0 flex justify-end gap-2 border-t bg-popover px-5 py-3">
            {!last && <Button type="button" variant="ghost" size="lg" onClick={onClose}>Cancel</Button>}
            <SubmitButton busy={busy} variant={danger ? "destructive" : "default"}>{submit}</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** State for a small form: values, and a setter for one field that works with inputs. */
export function useForm<T extends Record<string, unknown>>(start: T) {
  const [values, setValues] = useState(start);
  const set = <K extends keyof T>(key: K, value: T[K]) => setValues((v) => ({ ...v, [key]: value }));
  const text = (key: keyof T) => ({ value: String(values[key] ?? ""), onChange: (e: { target: { value: string } }) => set(key, e.target.value as T[keyof T]) });
  return { values, set, text };
}
