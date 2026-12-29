import Link from "next/link";
import { LogoMark } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="card grid justify-items-center gap-4 p-10 text-center"><LogoMark on={false} className="size-12" /><div><h1 className="display text-2xl">Nobody lives here</h1><p className="mt-1 max-w-[40ch] text-soft">The address is wrong, or what was here has been deleted.</p></div><Button size="lg" nativeButton={false} render={<Link href="/app" />}>Go to the first page</Button></div>
    </main>
  );
}
