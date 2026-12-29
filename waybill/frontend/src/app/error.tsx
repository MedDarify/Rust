"use client";

import { Logo } from "@/components/art/logo";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="grid justify-items-center gap-3">
        <Logo />
        <h1 className="thin mt-4 text-4xl">This page stopped working</h1>
        <p className="text-soft">What you saved is safe. Load the page again to go on.</p>
        <Button size="lg" className="mt-3" onClick={reset}>Load it again</Button>
      </div>
    </main>
  );
}
