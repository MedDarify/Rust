import Link from "next/link";

import LogoMark from "@/components/LogoMark";

export default function NotFound() {
  return (
    <main className="grid min-h-svh place-items-center p-6">
      <div className="max-w-md">
        <LogoMark className="size-10" />
        <h1 className="mt-6 font-display text-4xl font-medium tracking-tight">This page doesn&rsquo;t exist</h1>
        <p className="mt-3 text-muted-foreground">
          The page may have moved, or the address has a typo.
        </p>
        <Link href="/dashboard" className="btn btn-primary mt-8">
          Go to your dashboard
        </Link>
      </div>
    </main>
  );
}
