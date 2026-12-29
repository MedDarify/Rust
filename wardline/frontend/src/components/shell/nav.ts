import { CalendarDays, ChartNoAxesColumn, FlaskConical, LayoutGrid, type LucideIcon, ReceiptText, Settings, Sparkles, Stethoscope, Sunrise, UsersRound, Waypoints } from "lucide-react";
import type { Area } from "@/lib/types";

export type NavItem = { href: string; name: string; icon: LucideIcon; area: Area | null; about?: string };
/** In the order of a day at work. The first six that a role may open stand in the bar, the rest is under More. */
export const NAV: NavItem[] = [
  { href: "/app", name: "Overview", icon: LayoutGrid, area: null },
  { href: "/app/patients", name: "Patients", icon: UsersRound, area: "patients" },
  { href: "/app/schedule", name: "Schedule", icon: CalendarDays, area: "schedule" },
  { href: "/app/flow", name: "Patient flow", icon: Waypoints, area: "flow" },
  { href: "/app/billing", name: "Billing", icon: ReceiptText, area: "claims" },
  { href: "/app/reports", name: "Reports", icon: ChartNoAxesColumn, area: "reports" },
  { href: "/app/labs", name: "Labs", icon: FlaskConical, area: "clinical", about: "Orders, samples and results" },
  { href: "/app/agents", name: "Agents", icon: Sparkles, area: "agents", about: "Suggestions that wait for a person" },
  { href: "/app/staff", name: "Staff", icon: Stethoscope, area: "staff", about: "People and shifts" },
  { href: "/app/brief", name: "Daily brief", icon: Sunrise, area: null, about: "The day in a few sentences" },
  { href: "/app/settings", name: "Settings", icon: Settings, area: null, about: "Your account, people and roles" },
];
export const isHere = (path: string, href: string) => (href === "/app" ? path === "/app" : path === href || path.startsWith(`${href}/`));
