"use client";

import { LogoMark } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="grid min-h-[70dvh] place-items-center p-4">
      <div role="alert" className="card grid justify-items-center gap-4 p-10 text-center"><LogoMark on={false} className="size-12" /><div><h1 className="display text-2xl">This page stopped working</h1><p className="mt-1 max-w-[44ch] text-soft">What you saved is safe. Try again, or load the page new.</p></div><Button size="lg" onClick={reset}>Try again</Button></div>
    </main>
  );
}
