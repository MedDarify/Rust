"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { Load, Tag } from "@/components/shared/bits";
import { AreaField, errorOf, FormDialog, otherError, PickField, SwitchField, TextField, useForm } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { act } from "@/lib/act";
import { plural } from "@/lib/format";
import { useCan } from "@/lib/hooks";
import type { Template } from "@/lib/types";
import { api } from "@/store/api";

const TOPICS = [
  { value: "LATE", label: "A load is late" }, { value: "ETA", label: "Question about the arrival" }, { value: "NOT_YET", label: "It has not left yet" }, { value: "DELIVERED", label: "It is delivered" }, { value: "SOLVED", label: "A problem is solved" },
  { value: "COLD", label: "Temperature" }, { value: "PAPER", label: "Papers" }, { value: "LOAD", label: "A new load" }, { value: "COMPLAINT", label: "A complaint" }, { value: "OTHER", label: "Everything else" },
];
/** Example values, so a text can be read the way a customer reads it. */
const LIKE: Record<string, string> = { name: "Hind", shipment: "WB-46459", from: "Casablanca", to: "Agadir", goods: "tomatoes", eta: "14:20", window: "13:30 to 15:00", near: "Chichaoua", driver: "Youssef", reason: "slow traffic near Marrakech", leaves: "08:00" };
export const asRead = (text: string) => text.replace(/\{([a-z ]+)\}/g, (all, key: string) => LIKE[key] ?? all);

export function TemplatesDialog({ onClose }: { onClose: () => void }) {
  const q = api.useTemplatesQuery();
  const can = useCan();
  const [picked, setPicked] = useState<string | null>(null);
  if (!q.data) return <FormDialog open wide last onClose={onClose} title="Templates" submit="Close" busy={false} onSubmit={onClose}><Load q={q} rows={2}>{() => null}</Load></FormDialog>;
  const { templates, fields } = q.data;
  const now = picked === "new" ? undefined : (templates.find((t) => t.id === picked) ?? templates[0]);
  return <Editor key={now?.id ?? "new"} templates={templates} template={now} fields={fields} may={can("message")} onPick={setPicked} onClose={onClose} />;
}

function Editor({ templates, template: t, fields, may, onPick, onClose }: { templates: Template[]; template?: Template; fields: string[]; may: boolean; onPick: (id: string) => void; onClose: () => void }) {
  const area = useRef<HTMLDivElement>(null);
  const { values: v, set, text } = useForm({ name: t?.name ?? "", topic: t?.topic ?? "OTHER", text: t?.text ?? "Hello {name}, ", auto: t?.auto ?? false });
  const [save, { isLoading, error }] = api.useSaveTemplateMutation();
  const [drop] = api.useDropTemplateMutation();
  const put = (field: string) => {
    const box = area.current?.querySelector("textarea");
    const at = box?.selectionStart ?? v.text.length;
    set("text", `${v.text.slice(0, at)}{${field}}${v.text.slice(box?.selectionEnd ?? at)}`);
    requestAnimationFrame(() => {
      box?.focus();
      box?.setSelectionRange(at + field.length + 2, at + field.length + 2);
    });
  };
  return (
    <FormDialog open wide onClose={onClose} title="Templates" note="Texts for messages that come up every day. The words in braces are filled in from live data." submit={may ? "Save template" : "Close"} last={!may} busy={isLoading} error={otherError(error, ["name", "text"])} onSubmit={async () => {
      if (!may) return onClose();
      const r = await save({ id: t?.id ?? "", ...v });
      if (!r.data) return;
      onPick(r.data.id);
      toast.success("Template saved");
    }}>
      <div className="grid gap-5 sm:grid-cols-[12rem_minmax(0,1fr)]">
        <div>
          <ul className="grid gap-0.5 max-sm:max-h-36 max-sm:overflow-y-auto">
            {templates.map((x) => <li key={x.id}><button type="button" aria-current={x.id === t?.id || undefined} onClick={() => onPick(x.id)} className={cn("ring-focus w-full rounded-lg px-3 py-2 text-left text-[0.8125rem]", x.id === t?.id ? "bg-panel font-medium" : "text-soft hover:text-ink")}>{x.name}{x.auto && <span className="block text-xs font-normal text-brand-ink">agent may send it</span>}</button></li>)}
          </ul>
          {may && <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => onPick("new")}><Plus />New template</Button>}
        </div>
        <fieldset disabled={!may} className="grid content-start gap-4">
          <div className="grid gap-4 sm:grid-cols-2"><TextField label="Name" {...text("name")} maxLength={80} error={errorOf(error, "name")} /><PickField label="Used for" value={v.topic} onChange={(x) => set("topic", x)} options={TOPICS} /></div>
          <div ref={area}><AreaField label="Text" rows={5} {...text("text")} maxLength={2000} error={errorOf(error, "text")} /></div>
          {may && <div className="-mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Put a value into the text">{fields.map((f) => <button key={f} type="button" onClick={() => put(f)} className="ring-focus rounded-full"><Tag tone="brand">{f}</Tag></button>)}</div>}
          <div className="rounded-xl bg-panel p-3.5"><p className="mb-1 text-xs text-soft">With example values it reads like this</p><p className="text-sm whitespace-pre-wrap">{asRead(v.text)}</p></div>
          <SwitchField label="The agent may send this on its own" hint="Only inside the limits you set on the page of the Customer Agent." checked={v.auto} onChange={(x) => set("auto", x)} disabled={!may} />
          {t && <p className="flex items-center justify-between text-xs text-soft">{t.uses ? `Used ${plural(t.uses, "time")}` : "Not used so far"}{may && <Button type="button" variant="ghost" size="sm" className="text-bad-ink" onClick={async () => { if (await act(drop(t.id), "The template is gone")) onPick(""); }}><Trash2 />Delete</Button>}</p>}
        </fieldset>
      </div>
    </FormDialog>
  );
}
