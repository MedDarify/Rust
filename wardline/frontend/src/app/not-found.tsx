import Link from "next/link";
import { Logo } from "@/components/art/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center">
      <Logo />
      <h1 className="wide text-2xl font-semibold">This page does not exist</h1>
      <p className="max-w-[40ch] text-sm text-soft">The address may be old or misspelled.</p>
      <Button size="lg" nativeButton={false} render={<Link href="/app" />}>Go to the overview</Button>
    </main>
  );
}
