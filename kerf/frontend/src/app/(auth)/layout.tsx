import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/art/logo";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,34rem)] lg:p-3 xl:grid-cols-2">
      <aside aria-hidden className="deep relative overflow-hidden rounded-3xl max-lg:hidden">
        <Image src="/machines/laser.webp" alt="" fill priority sizes="50vw" className="object-contain p-[5%]" />
      </aside>
      <div className="flex flex-col px-5 pb-12 sm:px-10">
        <header className="py-6 sm:py-8"><Link href="/" className="ring-focus inline-block rounded-full"><Logo /></Link></header>
        <main className="mx-auto w-full max-w-md lg:my-auto"><Suspense>{children}</Suspense></main>
      </div>
    </div>
  );
}
