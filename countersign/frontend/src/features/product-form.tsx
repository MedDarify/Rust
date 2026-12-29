"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AreaField, errorOf, FormDialog, otherError, PickField, SwitchField, TextField, useForm } from "@/components/shared/form";
import { fromCents, toCents } from "@/lib/format";
import { useSend } from "@/lib/queries";
import type { Product } from "@/lib/types";

const FIELDS = ["name", "sku", "category", "supplier", "price_cents", "cost_cents", "on_hand", "lead_days", "description"];
const whole = (t: string) => (/^\d+$/.test(t.trim()) ? Number(t) : -1);

/** Adds a product, or changes one. */
export function ProductForm({ product: p, onClose }: { product?: Product; onClose: () => void }) {
  const router = useRouter();
  const send = useSend<Product>({ quiet: true });
  const f = useForm({
    name: p?.name ?? "", sku: p?.sku ?? "", category: p?.category ?? "Home", supplier: p?.supplier ?? "",
    price: p ? fromCents(p.price_cents) : "", cost: p ? fromCents(p.cost_cents) : "", on_hand: String(p?.on_hand ?? 0), lead_days: String(p?.lead_days ?? 14),
    description: p?.description ?? "", has_size_guide: p?.has_size_guide ?? false,
  });
  const v = f.values;
  const err = (k: string) => errorOf(send.error, k);
  const text = (t: string) => t.trim() || (p ? "" : null);
  return (
    <FormDialog
      open wide onClose={onClose} title={p ? `Edit ${p.name}` : "Add a product"} submit={p ? "Save changes" : "Add product"} busy={send.isPending} error={otherError(send.error, FIELDS)}
      onSubmit={() => send.mutate({
        path: p ? `/products/${p.id}` : "/products", method: p ? "PATCH" : "POST",
        body: { name: text(v.name), sku: text(v.sku), category: v.category, supplier: text(v.supplier), description: v.description, price_cents: toCents(v.price) || 0, cost_cents: v.cost.trim() ? (Number.isNaN(toCents(v.cost)) ? -1 : toCents(v.cost)) : 0, on_hand: whole(v.on_hand), lead_days: whole(v.lead_days), has_size_guide: v.has_size_guide },
      }, { onSuccess: (r) => { toast.success(p ? "Changes saved" : `${r.name} added`); onClose(); if (!p) router.push(`/app/products/${r.id}`); } })}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Name" autoFocus error={err("name")} {...f.text("name")} />
        <TextField label="SKU" hint="Your own short code for it" error={err("sku")} {...f.text("sku")} />
        <PickField label="Category" value={v.category} onChange={(c) => f.set("category", c)} options={["Kitchen", "Home", "Wear", "Camp"].map((c) => ({ value: c, label: c }))} error={err("category")} />
        <TextField label="Supplier" error={err("supplier")} {...f.text("supplier")} />
        <TextField label="Price" before="$" inputMode="decimal" error={err("price_cents")} {...f.text("price")} />
        <TextField label="What one costs you" before="$" inputMode="decimal" error={err("cost_cents")} {...f.text("cost")} />
        <TextField label="Units on the shelf" inputMode="numeric" error={err("on_hand")} {...f.text("on_hand")} />
        <TextField label="Delivery time from the supplier" after="days" inputMode="numeric" error={err("lead_days")} {...f.text("lead_days")} />
      </div>
      <AreaField label="Description" rows={4} error={err("description")} {...f.text("description")} />
      {v.category === "Wear" && <SwitchField label="Has a size guide" hint="Clothes without one come back more often." checked={v.has_size_guide} onChange={(x) => f.set("has_size_guide", x)} />}
    </FormDialog>
  );
}
