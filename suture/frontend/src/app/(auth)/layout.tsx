import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/art/logo";

/** The way of a visit, sewn on dark green cloth. */
const STEPS = ["Booked", "Seen", "Signed", "Sent", "Paid"];

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,2fr)_3fr]">
      <aside aria-hidden className="relative overflow-hidden bg-green-deep text-white max-lg:hidden">
        <div className="absolute inset-0 grid content-center gap-0 pl-[18%]">
          {STEPS.map((s, i) => (
            <div key={s} className="relative py-[3.2vh] pl-14">
              {i < STEPS.length - 1 && <span className="stitch-down absolute top-1/2 left-[7px] h-full w-[3px] text-[#6fd1a4]" />}
              <span className="absolute top-1/2 left-0 z-1 size-[17px] -translate-y-1/2 rounded-full border-[3px] border-[#6fd1a4] bg-green-deep" />
              <span className="say text-5xl xl:text-6xl">{s}</span>
            </div>
          ))}
        </div>
      </aside>
      <div className="flex flex-col bg-sheet px-5 pb-12 sm:px-10">
        <header className="py-6 sm:py-8"><Link href="/" className="ring-focus inline-block rounded-lg"><Logo /></Link></header>
        <main className="mx-auto w-full max-w-md lg:my-auto"><Suspense>{children}</Suspense></main>
      </div>
    </div>
  );
}
