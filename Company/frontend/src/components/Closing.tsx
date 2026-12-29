"use client";

import Link from "next/link";

import LogoMark from "@/components/LogoMark";
import { sections } from "@/components/SiteHeader";
import { BLANK, useDraft } from "@/core/draft";
import { useSignedIn } from "@/core/visitor";
import { siteName } from "@/types/site";

export default function Closing() {
  const { draft } = useDraft(BLANK);
  const signedIn = useSignedIn();
  const name = draft.company.trim();

  return (
    <div className="mx-auto max-w-[88rem] px-3 pb-3 sm:px-6 sm:pb-6">
      <section className="tile-green flex flex-col items-start justify-between gap-12 rounded-[2.5rem] p-8 sm:min-h-96 sm:rounded-[3rem] sm:p-14">
        <h2 className="max-w-5xl font-display text-5xl leading-[1.02] font-medium tracking-tight text-balance break-words sm:text-8xl">
          {name ? `${name} is one form away.` : "Set up your company in two steps."}
        </h2>
        <div className="flex w-full flex-wrap items-end justify-between gap-6">
          <p className="max-w-md text-lg text-muted-foreground">
            Name the company and its first building, then create the admin account.
          </p>
          <Link href="/sign-up" className="btn btn-primary h-14 max-w-full px-8 text-base">
            <span className="truncate">Create {name || "your company"}</span>
          </Link>
        </div>
      </section>

      <footer className="tile-ink mt-3 rounded-[2.5rem] sm:rounded-[3rem]">
        <div className="px-8 pt-12 pb-8 sm:px-14">
          <div className="grid gap-x-8 gap-y-10 sm:grid-cols-[2fr_1fr_1fr]">
            <div>
              <Link href="/" className="inline-flex items-center gap-3 font-display text-3xl font-medium tracking-tight">
                <LogoMark className="size-9" />
                {siteName}
              </Link>
              <p className="mt-3 max-w-xs leading-relaxed text-muted-foreground">Buildings, teams and tasks in one place.</p>
            </div>
            <FooterLinks title="On this page" links={sections} />
            <FooterLinks
              title="Your company"
              links={[
                signedIn ? ["Open dashboard", "/dashboard"] : ["Sign in", "/sign-in"],
                ["Create company", "/sign-up"],
              ]}
            />
          </div>
          <p className="mt-14 border-t pt-6 text-sm text-muted-foreground">
            &copy; {new Date().getFullYear()} {siteName}
          </p>
        </div>
      </footer>
    </div>
  );
}

function FooterLinks({ title, links }: { title: string; links: string[][] }) {
  return (
    <nav aria-label={title}>
      <h2 className="font-display text-xl font-medium tracking-tight">{title}</h2>
      <ul className="mt-3 flex flex-col gap-2.5 text-muted-foreground">
        {links.map(([label, href]) => (
          <li key={href}>
            <Link
              href={href}
              className="rounded-sm underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-signal"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
