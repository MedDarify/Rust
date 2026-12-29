import { Dock, PhoneBar } from "@/components/shell/dock";
import { Finder } from "@/components/shell/finder";
import { Topbar } from "@/components/shell/topbar";

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#page" className="sr-only z-50 rounded-full bg-brand px-4 py-2 text-brand-on focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to the page</a>
      <Dock />
      <div className="relative lg:pl-[5.25rem]">
        <Topbar />
        <main id="page" className="mx-auto w-full max-w-[86rem] px-3 pb-28 sm:px-6 lg:px-7 lg:pt-5 lg:pb-8">{children}</main>
      </div>
      <PhoneBar />
      <Finder />
    </>
  );
}
