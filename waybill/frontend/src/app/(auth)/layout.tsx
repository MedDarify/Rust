import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/art/logo";
import { TruckView } from "@/components/three/truck-view";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh lg:p-3">
      <div className="grid flex-1 bg-sheet lg:grid-cols-2 lg:overflow-hidden lg:rounded-[1.875rem] lg:border-[3px] lg:border-sheet lg:shadow-[0_30px_80px_-50px_rgb(0_0_0/0.35)]">
        <div className="flex flex-col px-5 pb-12 sm:px-10">
          <header className="py-6 sm:py-8"><Link href="/" className="ring-focus inline-block rounded-xl"><Logo /></Link></header>
          <main className="mx-auto w-full max-w-md lg:my-auto"><Suspense>{children}</Suspense></main>
        </div>
        <aside className="relative rounded-[1.625rem] bg-panel max-lg:hidden">
          <TruckView label="A white truck with the name Waybill on its trailer" moving className="absolute! inset-0" />
          <p className="thin absolute top-10 right-10 left-10 text-[2.5rem] leading-[1.1] text-balance">Six agents watch every load. You decide what happens.</p>
        </aside>
      </div>
    </div>
  );
}
