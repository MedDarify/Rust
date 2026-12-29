import { CalendarDays, ChartNoAxesColumn, House, type LucideIcon, MapPin, ReceiptText, Sparkles, Stethoscope, UsersRound, UserRound } from "lucide-react";
import type { Area } from "@/lib/types";

type Tab = { href: string; name: string; area: Area };
export type NavItem = { href: string; name: string; icon: LucideIcon; areas: Area[]; tabs: Tab[] };

const part = (href: string, name: string, icon: LucideIcon, area?: Area, tabs: [path: string, name: string][] = []): NavItem => ({ href, name, icon, areas: area ? [area] : [], tabs: tabs.map(([path, n]) => ({ href: href + path, name: n, area: area! })) });
/** In the order a visit goes through the practice. */
export const NAV: NavItem[] = [
  part("/app", "Overview", House),
  part("/app/patients", "Patients", UserRound, "patients"),
  part("/app/appointments", "Appointments", CalendarDays, "schedule", [["", "Calendar"], ["/waitlist", "Waitlist"], ["/load", "Next two weeks"]]),
  part("/app/clinical", "Clinical", Stethoscope, "clinical"),
  part("/app/billing", "Billing", ReceiptText, "billing", [["", "Month"], ["/claims", "Claims"], ["/appeals", "Appeals"], ["/payments", "Deposits"], ["/invoices", "Invoices"], ["/revenue", "Revenue"]]),
  part("/app/workforce", "Staff", UsersRound, "workforce", [["", "People"], ["/shifts", "Shifts"], ["/time-off", "Time off"]]),
  part("/app/locations", "Clinics", MapPin, "locations"),
  part("/app/intelligence", "Findings", Sparkles, "intelligence", [["", "Open"], ["/ask", "Ask"], ["/decided", "Decided"], ["/rules", "Rules"]]),
  part("/app/reports", "Reports", ChartNoAxesColumn, "reports", [["", "Analytics"], ["/written", "Written reports"]]),
];
export const isHere = (path: string, n: NavItem) => path === n.href || (n.href !== "/app" && path.startsWith(`${n.href}/`));
/** What a role may open. */
export const navFor = (can: (area: Area) => boolean) => NAV.filter((n) => n.areas.every(can));
