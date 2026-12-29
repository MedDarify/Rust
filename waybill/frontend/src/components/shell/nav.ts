import { Building2, ChartNoAxesColumn, Contrast, FileText, IdCard, LayoutGrid, type LucideIcon, Map, MessagesSquare, Package, Route, Send, Settings, TriangleAlert, Truck } from "lucide-react";
import type { Badges } from "@/lib/types";

export type NavItem = { href: string; name: string; icon: LucideIcon; badge?: { of: keyof Badges; tone: "bad" | "dark" | "brand"; says: string } };

const item = (path: string, name: string, icon: LucideIcon, badge?: NavItem["badge"]): NavItem => ({ href: `/app${path}`, name, icon, ...(badge && { badge }) });

/** The rail, in groups: the day, the people and things, what the agents and numbers say. */
export const NAV: NavItem[][] = [
  [
    item("", "Today", LayoutGrid),
    item("/shipments", "Shipments", Package),
    item("/dispatch", "Dispatch", Send),
    item("/tracking", "Tracking", Map),
    item("/routes", "Routes", Route),
    item("/exceptions", "Exceptions", TriangleAlert, { of: "exceptions", tone: "bad", says: "open" }),
  ],
  [
    item("/drivers", "Drivers", IdCard),
    item("/vehicles", "Vehicles", Truck),
    item("/customers", "Customers", Building2),
    item("/inbox", "Inbox", MessagesSquare, { of: "inbox", tone: "dark", says: "not read" }),
  ],
  [
    item("/agents", "Agents", Contrast, { of: "agents", tone: "brand", says: "wait for you" }),
    item("/analytics", "Analytics", ChartNoAxesColumn),
    item("/documents", "Documents", FileText),
  ],
];
export const SETTINGS = item("/settings", "Settings", Settings);
export const PAGES = [...NAV.flat(), SETTINGS];
export const isHere = (path: string, n: NavItem) => path === n.href || (n.href !== "/app" && path.startsWith(`${n.href}/`));
