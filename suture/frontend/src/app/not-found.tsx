import Link from "next/link";
import { Logo } from "@/components/art/logo";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="grid justify-items-center gap-3">
        <Logo />
        <h1 className="say mt-4 text-3xl">This page does not exist</h1>
        <p className="text-soft">The link may be old, or a letter is missing.</p>
        <Link href="/app" className="ring-focus mt-3 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground">Go to the overview</Link>
      </div>
    </main>
  );
}
