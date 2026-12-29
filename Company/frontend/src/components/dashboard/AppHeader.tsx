"use client";

import { ChevronDown, LogOut, Settings } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import useSWR from "swr";

import LogoMark from "@/components/LogoMark";
import ThemeToggle from "@/components/ThemeToggle";
import { Select } from "@/components/shared/Field";
import { PersonAvatar } from "@/components/shared/Person";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isCurrent, type NavGroup } from "@/config/navigation";
import { request } from "@/core/http";
import { useNotify } from "@/core/notify";
import { useSession } from "@/core/session";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { SearchBox } from "@/features/search/SearchBox";
import { cn } from "@/lib/utils";
import { siteName } from "@/types/site";
import type { Company } from "@/types/types";
import { roleLabel } from "@/utils/format";
import { useMenu } from "./use-menu";

export function AppHeader() {
  const { session } = useSession();
  return (
    <header className="sticky top-0 z-30 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-[88rem] items-center gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Link
            href="/dashboard"
            aria-label={`${siteName}, overview`}
            className="shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
          >
            <LogoMark className="size-8" />
          </Link>
          {session.is_super ? (
            <CompanySwitcher />
          ) : (
            <p className="truncate font-display text-lg font-medium tracking-tight">{session.company.name}</p>
          )}
        </div>
        <TopBar />
        <div className="flex flex-1 items-center justify-end gap-1.5">
          <SearchBox />
          <ThemeToggle />
          <NotificationBell />
          <Account />
        </div>
      </div>
    </header>
  );
}

const tab =
  "relative flex h-10 items-center gap-1 rounded-full px-3.5 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-signal xl:px-4.5";

/** On wide screens. Phones and tablets get the dock at the bottom. */
function TopBar() {
  const pathname = usePathname();
  const menu = useMenu();
  return (
    <nav aria-label="Main" className="hidden rounded-full bg-tile p-1 lg:block">
      <ul className="flex">
        {menu.flatMap((group) =>
          group.flat || group.items.length === 1
            ? group.items.map((item) => (
                <li key={item.href}>
                  <Tab active={isCurrent(pathname, item.href)}>
                    <Link
                      href={item.href}
                      aria-current={isCurrent(pathname, item.href) ? "page" : undefined}
                      className={cn(tab, isCurrent(pathname, item.href) ? "text-ink" : "text-white/75 hover:text-white")}
                    >
                      {item.label}
                    </Link>
                  </Tab>
                </li>
              ))
            : [<GroupTab key={group.label} group={group} pathname={pathname} />],
        )}
      </ul>
    </nav>
  );
}

function Tab({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <div className="relative">
      {active && (
        <motion.span
          aria-hidden
          layoutId="top-bar"
          transition={{ type: "spring", stiffness: 480, damping: 40 }}
          className="absolute inset-0 rounded-full bg-signal"
        />
      )}
      {children}
    </div>
  );
}

/** Several pages behind one word, so the bar stays short and never moves. */
function GroupTab({ group, pathname }: { group: NavGroup; pathname: string }) {
  const current = group.items.find((item) => isCurrent(pathname, item.href));
  return (
    <li>
      <Tab active={!!current}>
        <DropdownMenu>
          <DropdownMenuTrigger className={cn(tab, "pr-2.5 xl:pr-3", current ? "text-ink" : "text-white/75 hover:text-white")}>
            {group.label}
            <ChevronDown aria-hidden className="size-3.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" sideOffset={10} className="w-56 rounded-2xl p-1.5">
            {group.items.map(({ href, label, icon: Icon }) => (
              <DropdownMenuItem
                key={href}
                className="h-10 gap-3 rounded-xl px-3"
                render={<Link href={href} aria-current={isCurrent(pathname, href) ? "page" : undefined} />}
              >
                <Icon />
                {label}
                {isCurrent(pathname, href) && <span aria-hidden className="ml-auto size-2 rounded-full bg-signal" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </Tab>
    </li>
  );
}

function Account() {
  const { session, signOut } = useSession();
  const notify = useNotify();
  const { employee } = session;
  const name = `${employee.firstname} ${employee.lastname}`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account: ${name}`}
        className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <PersonAvatar name={name} className="size-10" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={10} className="w-60 rounded-2xl p-1.5">
        <div className="px-3 py-2">
          <p className="truncate font-medium">{name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {employee.job_title || roleLabel(employee.roles[0] ?? "employee")}
          </p>
        </div>
        <DropdownMenuItem className="h-10 gap-3 rounded-xl px-3" render={<Link href="/dashboard/settings" />}>
          <Settings />
          Settings
        </DropdownMenuItem>
        <DropdownMenuItem
          className="h-10 gap-3 rounded-xl px-3"
          onClick={() => signOut().catch((error) => notify.error("Couldn't sign out", error))}
        >
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Super admins choose which company every page is about. */
function CompanySwitcher() {
  const { companyId, setCompanyId } = useSession();
  const { data } = useSWR<Company[]>("/api/companies", request);
  return (
    <Select
      aria-label="Company"
      value={companyId ?? ""}
      onChange={(event) => setCompanyId(event.target.value || null)}
      className="w-auto max-w-40 truncate rounded-full border-transparent bg-transparent pl-1! font-display text-base! font-medium tracking-tight hover:bg-muted"
    >
      <option value="">All companies</option>
      {data?.map((company) => (
        <option key={company.id} value={company.id}>
          {company.name}
        </option>
      ))}
    </Select>
  );
}
