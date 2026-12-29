import Link from "next/link";
import { Suspense } from "react";
import { RippleField } from "@/components/aceternity/ripple";
import { Logo } from "@/components/art/logo";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative grid min-h-dvh grid-rows-[auto_1fr] overflow-hidden">
      <RippleField rows={18} cols={40} className="[mask-image:radial-gradient(70%_70%_at_50%_45%,black,transparent)]" />
      <header className="pointer-events-none relative z-10 p-5 sm:p-8"><Link href="/" className="ring-focus pointer-events-auto inline-block rounded-full"><Logo /></Link></header>
      <main className="pointer-events-none relative z-10 grid items-start justify-items-center px-4 pt-[4vh] pb-16"><div className="lift pointer-events-auto w-full max-w-md rounded-2xl bg-sheet p-6 sm:p-8"><Suspense>{children}</Suspense></div></main>
    </div>
  );
}
