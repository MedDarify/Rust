import Link from "next/link";
import { Logo } from "@/components/art/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center justify-items-start gap-4 p-6">
      <Logo />
      <h1 className="wide text-3xl font-semibold">This page doesn&apos;t exist</h1>
      <p className="text-soft">The link may be old, or it has a typo.</p>
      <Button size="lg" nativeButton={false} render={<Link href="/app" />}>Go to your store</Button>
    </main>
  );
}
