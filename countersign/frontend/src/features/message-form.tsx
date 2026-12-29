"use client";

import { toast } from "sonner";
import { AreaField, errorOf, FormDialog, otherError, TextField, useForm } from "@/components/shared/form";
import { plural } from "@/lib/format";
import { useSend } from "@/lib/queries";

/** Writes to one person or to a whole group. */
export function MessageForm({ path, to, people, onClose }: { path: string; to: string; people: number; onClose: () => void }) {
  const send = useSend<{ saved: number }>({ quiet: true });
  const f = useForm({ subject: "", body: "Hi {first_name},\n\n" });
  return (
    <FormDialog open wide onClose={onClose} title={`Write to ${to}`} submit={people > 1 ? `Save for ${plural(people, "person", "people")}` : "Save message"} busy={send.isPending} error={otherError(send.error, ["subject", "body"])}
      note="The message is saved on each customer's page. Email is not connected yet, so nothing is sent."
      onSubmit={() => send.mutate({ path, body: f.values }, { onSuccess: (r) => { toast.success(`Saved for ${plural(r.saved, "person", "people")}`); onClose(); } })}>
      <TextField label="Subject" autoFocus error={errorOf(send.error, "subject")} {...f.text("subject")} />
      <AreaField label="Message" rows={8} hint="{first_name} becomes the customer's first name" error={errorOf(send.error, "body")} {...f.text("body")} />
    </FormDialog>
  );
}
