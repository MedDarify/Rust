"use client";

import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { usdRound } from "@/lib/format";
import type { Slip } from "@/lib/types";
import { useSend } from "@/lib/queries";

export type Edits = { quantity?: number; price_cents?: number; amount_cents?: number; description?: string };

/** What a signature did, said the way the button said it. */
function done(s: Slip) {
  const p = s.payload;
  switch (s.kind) {
    case "reorder": return `Ordered ${p.quantity} from ${p.supplier}`;
    case "price": return "Price changed";
    case "refund": return `Refunded ${usdRound(p.amount_cents ?? 0)}`;
    case "hold": return `Order ${p.order_number} is on hold`;
    case "size_guide": return "Size guide added";
    case "describe": return "Description saved";
  }
}

/** Signs a slip. The request and the signature drawing run side by side, and the slip leaves when both are done. */
export function useSign() {
  const undo = useSend();
  return useMutation<Slip, ApiError, { slip: Slip; edits?: Edits }>({
    mutationFn: async ({ slip, edits }) => (await Promise.all([api<Slip>(`/decisions/${slip.id}/approve`, "POST", edits), new Promise((r) => setTimeout(r, 950))]))[0],
    onSuccess: (slip) => {
      toast.success(done(slip), { action: { label: "Undo", onClick: () => undo.mutate({ path: `/decisions/${slip.id}/undo` }, { onSuccess: () => toast("Undone. The slip is back on the pile.") }) }, duration: 8000 });
    },
  });
}
