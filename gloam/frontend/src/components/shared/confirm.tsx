"use client";

import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

/** Asks once more before something that is hard to take back. `calm` is for good news, such as a signature. */
export function Confirm({ open, onClose, title, children, action, busy, onConfirm, calm }: { calm?: boolean;  open: boolean; onClose: () => void; title: string; children: React.ReactNode; action: string; busy: boolean; onConfirm: () => void }) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{children}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="ghost" onClick={onClose}>{calm ? "Not yet" : "Keep it"}</Button>
          <Button variant={calm ? "default" : "destructive"} disabled={busy} onClick={onConfirm}>{action}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
