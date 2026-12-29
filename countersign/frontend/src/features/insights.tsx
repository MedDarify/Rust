"use client";

import { Download, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CopyField } from "@/components/shared/copy-field";
import { Load, PageHead } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { day, plural } from "@/lib/format";
import { useCan, useReport, useSend } from "@/lib/queries";
import { ReportView } from "./report-view";

export function InsightsPage() {
  const q = useReport();
  const may = useCan("admin");
  const [open, setOpen] = useState(false);
  const r = q.data;
  return (
    <>
      <PageHead title="Insights" note={r && `${day(r.from)} to ${day(r.to)}, against the 7 days before.`}>
        <Button size="lg" variant="outline" nativeButton={false} render={<a href="/api/insights/csv" download />}><Download />Download</Button>
        {may && <Button size="lg" onClick={() => setOpen(true)}><Share2 />Share</Button>}
      </PageHead>
      <Load q={q}>{(x) => <ReportView r={x} />}</Load>
      <Share open={open} onClose={() => setOpen(false)} active={r?.shared ?? 0} />
    </>
  );
}

function Share({ open, onClose, active }: { open: boolean; onClose: () => void; active: number }) {
  const make = useSend<{ path: string }>();
  const stop = useSend();
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onClose(); make.reset(); } }}>
      <DialogContent>
        <DialogHeader><DialogTitle className="text-lg font-semibold">Share this report</DialogTitle><DialogDescription>Anyone with the link can read a copy of the report as it is now. The link works for 14 days.</DialogDescription></DialogHeader>
        {make.data ? <CopyField label="Link to the report" value={`${window.location.origin}${make.data.path}`} /> : <Button size="lg" className="justify-self-start" disabled={make.isPending} onClick={() => make.mutate({ path: "/insights/share" })}>Make a link</Button>}
        {active > 0 && <div className="flex items-center justify-between gap-3 border-t pt-3 text-sm text-soft"><span>{plural(active, "link works", "links work")} right now</span><Button variant="ghost" disabled={stop.isPending} onClick={() => stop.mutate({ path: "/insights/share", method: "DELETE" }, { onSuccess: () => { make.reset(); toast("All report links are off"); } })}>Turn off all links</Button></div>}
      </DialogContent>
    </Dialog>
  );
}
