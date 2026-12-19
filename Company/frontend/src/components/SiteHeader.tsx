import Link from "next/link";
import LogoMark from "./LogoMark";
import ThemeToggle from "./ThemeToggle";
import { siteName } from "@/types/site";

export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur-md transition-colors dark:border-zinc-800 dark:bg-zinc-950/90">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link
          href="/"
          className="flex items-center gap-2.5 font-display text-xl font-semibold tracking-tight text-ink dark:text-zinc-50"
        >
          <LogoMark />
          {siteName}
        </Link>

        <nav
          aria-label="Main"
          className="hidden items-center gap-8 text-sm font-medium text-slate md:flex dark:text-zinc-400"
        >
          <a href="#structure" className="transition-colors hover:text-ink dark:hover:text-zinc-100">
            Structure
          </a>
          <a href="#tasks" className="transition-colors hover:text-ink dark:hover:text-zinc-100">
            Tasks
          </a>
          <a href="#roles" className="transition-colors hover:text-ink dark:hover:text-zinc-100">
            Roles
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link
            href="/sign-in"
            className="rounded-md px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-vellum dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            Sign in
          </Link>
          <Link href="/sign-up" className="btn btn-dark !px-4 !py-2 text-sm">
            Create company
          </Link>
        </div>
      </div>
    </header>
  );
}