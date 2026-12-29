"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { copy } from "@/lib/hooks";

/** Text that is made to be copied: a link or a key. */
export function CopyField({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex gap-2">
      <Input readOnly aria-label={label} value={value} onFocus={(e) => e.target.select()} className="h-9 bg-sheet" />
      <Button type="button" size="lg" variant="outline" onClick={async () => setCopied(await copy(value))}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}</Button>
    </div>
  );
}
