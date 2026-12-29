import { BookOpenText, CalendarDays, ChartColumn, CheckCheck, Compass, House, type LucideIcon, MessagesSquare, Settings, ShieldCheck, Sparkles, UsersRound, Workflow } from "lucide-react";

export type Page = { href: string; name: string; short?: string; icon: LucideIcon; badge?: "waiting" | "answers" };
export const MAIN: Page[] = [
  { href: "/app", name: "Home", icon: House },
  { href: "/app/people", name: "People", icon: UsersRound, badge: "waiting" },
  { href: "/app/conversations", name: "Conversations", short: "Talks", icon: MessagesSquare },
  { href: "/app/calendar", name: "Calendar", icon: CalendarDays },
  { href: "/app/team", name: "My AI team", icon: Sparkles, badge: "answers" },
  { href: "/app/results", name: "Results", icon: ChartColumn },
  { href: "/app/settings", name: "Settings", icon: Settings },
];
/** Pages below the main ones, for the search. */
export const MORE: Page[] = [
  { href: "/app/team/answers", name: "Check and approve", icon: CheckCheck },
  { href: "/app/team/knowledge", name: "Business info", icon: BookOpenText },
  { href: "/app/team/rules", name: "Contact rules", icon: ShieldCheck },
  { href: "/app/team/letters", name: "Letters to new businesses", icon: Compass },
  { href: "/app/settings/scenes", name: "Behind the scenes", icon: Workflow },
];
export const isHere = (path: string, href: string) => (href === "/app" ? path === href : path === href || path.startsWith(`${href}/`));
