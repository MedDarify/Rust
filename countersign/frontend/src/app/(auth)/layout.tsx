import Link from "next/link";
import { Logo } from "@/components/art/logo";
import { Desk } from "@/components/landing/shots";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <main className="flex flex-col bg-sheet p-5 sm:p-8">
        <Link href="/" className="self-start rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"><Logo /></Link>
        <div className="m-auto w-full max-w-sm py-10">{children}</div>
      </main>
      <aside className="hidden bg-sheet p-3 pl-0 lg:block">
        <div className="relative flex h-full flex-col overflow-hidden rounded-xl p-12 night">
          <p className="max-w-[16ch] text-4xl leading-[1.08] font-semibold tracking-tight">The work is done. It only needs your name.</p>
          <div aria-hidden className="absolute top-64 left-12 w-[62rem]"><Desk name="home" alt="" className="border-white/10" /></div>
        </div>
      </aside>
    </div>
  );
}
