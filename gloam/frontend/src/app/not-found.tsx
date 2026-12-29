import Link from "next/link";
import { LogoMark } from "@/components/shell/logo";
import { LocalSky } from "@/components/shell/outside";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <LocalSky />
      <div className="glass-strong grid justify-items-center gap-3 rounded-3xl px-10 py-12 text-center"><LogoMark className="size-12" /><h1 className="display text-2xl">This page has gone down with the sun</h1><p className="max-w-[40ch] text-soft">The address is wrong, or what was here has been deleted.</p><Button className="mt-3" size="lg" nativeButton={false} render={<Link href="/app" />}>Go to the first page</Button></div>
    </main>
  );
}
