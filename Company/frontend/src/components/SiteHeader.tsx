"use client";

import Link from "next/link";

import { useSignedIn } from "@/core/visitor";
import { siteName } from "@/types/site";
import LogoMark from "./LogoMark";
import ThemeToggle from "./ThemeToggle";

export const sections = [
  ["Structure", "#structure"],
  ["Every day", "#inside"],
  ["Roles", "#roles"],
  ["Questions", "#questions"],
];

export default function SiteHeader() {
  const signedIn = useSignedIn();
  return (
    <header className="sticky top-3 z-30 mx-auto mt-3 max-w-[88rem] px-3 sm:px-6">
      <div className="flex h-16 items-center justify-between gap-3 rounded-full bg-card/90 pr-3 pl-5 shadow-lg shadow-black/5 backdrop-blur-md">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-full font-display text-xl font-medium tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LogoMark />
          {siteName}
        </Link>
        <nav aria-label="Main" className="hidden items-center text-sm font-medium md:flex">
          {sections.map(([label, href]) => (
            <a
              key={href}
              href={href}
              className="rounded-full px-4 py-2 outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          {signedIn ? (
            <Link href="/dashboard" className="btn btn-primary px-5! py-2.5! whitespace-nowrap">
              Open dashboard
            </Link>
          ) : (
            <>
              <Link
                href="/sign-in"
                className="rounded-full px-4 py-2.5 text-sm font-semibold whitespace-nowrap outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                Sign in
              </Link>
              <Link href="/sign-up" className="btn btn-primary hidden! px-5! py-2.5! sm:inline-flex!">
                Create company
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
