"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="grid min-h-[70dvh] place-items-center p-6">
      <div role="alert" className="glass-strong grid justify-items-center gap-3 rounded-3xl px-10 py-12 text-center"><h1 className="display text-2xl">This page stopped working</h1><p className="max-w-[44ch] text-soft">What you saved is safe. Try again, or load the page new.</p><Button className="mt-3" size="lg" onClick={reset}>Try again</Button></div>
    </main>
  );
}
