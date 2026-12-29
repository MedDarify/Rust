"use client";

import { useObserveError } from "@nestjs/observe-browser/next";
import { Logo } from "@/components/art/logo";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useObserveError(error);
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="grid justify-items-center gap-3">
        <Logo />
        <h1 className="wide mt-4 text-3xl font-semibold">This page stopped working</h1>
        <p className="text-soft">What you saved is safe. Load the page again to go on.</p>
        <button type="button" onClick={reset} className="ring-focus mt-3 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-page">Load it again</button>
      </div>
    </main>
  );
}
