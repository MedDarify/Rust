import {
  Activity,
  Bell,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardList,
  Landmark,
  LayoutDashboard,
  Network,
  Settings,
  ShieldCheck,
  Users,
  WalletCards,
  type LucideIcon,
} from "lucide-react";

import type { Can } from "@/core/access";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Only shown to people with this permission. */
  needs?: Can;
  superOnly?: boolean;
}

export interface NavGroup {
  label: string;
  /** Its pages sit side by side in the top bar. Other groups open as a menu. */
  flat?: boolean;
  items: NavItem[];
}

export const navigation: NavGroup[] = [
  {
    label: "Work",
    flat: true,
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { href: "/dashboard/tasks", label: "Tasks", icon: ClipboardList, needs: "read_tasks" },
      { href: "/dashboard/time-off", label: "Time off", icon: CalendarDays },
      { href: "/dashboard/employees", label: "People", icon: Users },
    ],
  },
  {
    label: "Places",
    items: [
      { href: "/dashboard/buildings", label: "Buildings", icon: Building2 },
      { href: "/dashboard/departments", label: "Departments", icon: Network },
    ],
  },
  {
    label: "Numbers",
    items: [
      { href: "/dashboard/analytics", label: "Analytics", icon: ChartNoAxesCombined, needs: "view_analytics" },
      { href: "/dashboard/payroll", label: "Payroll", icon: WalletCards, needs: "manage_salaries" },
    ],
  },
  {
    label: "Admin",
    items: [
      { href: "/dashboard/admin", label: "Activity", icon: Activity, needs: "view_activity" },
      { href: "/dashboard/roles", label: "Roles and access", icon: ShieldCheck },
      { href: "/dashboard/companies", label: "Companies", icon: Landmark, superOnly: true },
      { href: "/dashboard/notifications", label: "Notifications", icon: Bell },
      { href: "/dashboard/settings", label: "Settings", icon: Settings },
    ],
  },
];

export const isCurrent = (pathname: string, href: string) =>
  href === "/dashboard" ? pathname === href : pathname.startsWith(href);
