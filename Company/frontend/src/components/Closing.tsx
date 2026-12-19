import Link from "next/link";
import LogoMark from "@/components/LogoMark";
import { siteName } from "@/types/site";

export default function Closing() {
  return (
    <>
      <section className="bg-ink text-paper dark:border-t dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 px-5 py-20 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="max-w-xl font-display text-4xl font-semibold leading-tight tracking-tight">
              Set up your company in two steps.
            </h2>
            <p className="mt-4 max-w-lg text-lg text-paper/75 dark:text-zinc-400">
              Name the company and its first building, then create the admin account.
            </p>
          </div>
          <Link href="/sign-up" className="btn btn-primary shrink-0">
            Create your company
          </Link>
        </div>
      </section>

      <footer className="border-t border-line bg-paper dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-slate dark:text-zinc-400">
          <span className="flex items-center gap-2 font-display text-base font-semibold text-ink dark:text-zinc-50">
            <LogoMark className="h-5 w-5" />
            {siteName}
          </span>
          <nav aria-label="Account" className="flex gap-6">
            <Link href="/sign-in" className="transition-colors hover:text-ink dark:hover:text-zinc-100">
              Sign in
            </Link>
            <Link href="/sign-up" className="transition-colors hover:text-ink dark:hover:text-zinc-100">
              Create company
            </Link>
          </nav>
          <span>
            &copy; {new Date().getFullYear()} {siteName}
          </span>
        </div>
      </footer>
    </>
  );
}