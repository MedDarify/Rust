import { Boxes, ChartNoAxesColumn, Factory, Handshake, LayoutGrid, type LucideIcon, Microscope, ShoppingCart, Sparkles, WalletCards } from "lucide-react";
import type { Area } from "@/lib/types";

type Tab = { href: string; name: string; area: Area };
/** `also` are the pages of one thing, such as one work order, that belong to this part. */
export type NavItem = { href: string; name: string; icon: LucideIcon; areas: Area[]; also: string[]; tabs: Tab[] };

const part = (href: string, name: string, icon: LucideIcon, tabs: Tab[], also: string[] = []): NavItem => ({ href, name, icon, tabs, also, areas: [...new Set(tabs.map((t) => t.area))] });
/** In the order a job goes through the shop. */
export const NAV: NavItem[] = [
  part("/app", "Home", LayoutGrid, []),
  part("/app/production", "Production", Factory, [
    { href: "/app/production", name: "Work orders", area: "production" },
    { href: "/app/production/schedule", name: "Schedule", area: "production" },
    { href: "/app/production/floor", name: "Shop floor", area: "floor" },
    { href: "/app/production/maintenance", name: "Maintenance", area: "floor" },
  ], ["/app/work-orders", "/app/work-centers"]),
  part("/app/inventory", "Inventory", Boxes, [
    { href: "/app/inventory", name: "Stock", area: "inventory" },
    { href: "/app/inventory/lots", name: "Lots", area: "inventory" },
    { href: "/app/inventory/movements", name: "Movements", area: "inventory" },
  ]),
  part("/app/purchasing", "Purchasing", ShoppingCart, [
    { href: "/app/purchasing", name: "Purchase orders", area: "purchasing" },
    { href: "/app/purchasing/suppliers", name: "Suppliers", area: "purchasing" },
  ], ["/app/purchase-orders", "/app/suppliers"]),
  part("/app/quality", "Quality", Microscope, [
    { href: "/app/quality", name: "Inspections", area: "quality" },
    { href: "/app/quality/reports", name: "Quality reports", area: "quality" },
  ]),
  part("/app/sales", "Sales", Handshake, [
    { href: "/app/sales", name: "Orders", area: "sales" },
    { href: "/app/sales/quotes", name: "Quotes", area: "sales" },
    { href: "/app/sales/customers", name: "Customers", area: "sales" },
    { href: "/app/sales/prices", name: "Prices", area: "sales" },
  ], ["/app/orders", "/app/quotes", "/app/customers"]),
  part("/app/finance", "Finance", WalletCards, [
    { href: "/app/finance", name: "Invoices", area: "finance" },
    { href: "/app/finance/payments", name: "Payments", area: "finance" },
    { href: "/app/finance/job-costs", name: "Job costs", area: "finance" },
  ], ["/app/invoices"]),
  part("/app/analytics", "Analytics", ChartNoAxesColumn, [{ href: "/app/analytics", name: "Analytics", area: "analytics" }]),
  part("/app/agents", "Agents", Sparkles, [
    { href: "/app/agents", name: "Suggestions", area: "agents" },
    { href: "/app/agents/history", name: "Decided", area: "agents" },
    { href: "/app/agents/rules", name: "Rules", area: "agents" },
  ]),
];
const under = (path: string, href: string) => path === href || path.startsWith(`${href}/`);
export const isHere = (path: string, n: NavItem) => (n.href === "/app" ? path === "/app" : [n.href, ...n.also].some((h) => under(path, h)));
/** What a role may open. A part opens on the first of its pages that is allowed. */
export const navFor = (can: (area: Area) => boolean) =>
  NAV.flatMap((n) => {
    if (!n.areas.length) return [n];
    const tabs = n.tabs.filter((t) => can(t.area));
    return tabs.length ? [{ ...n, tabs, href: tabs[0].href === n.href ? n.href : tabs[0].href, also: [...n.also, n.href] }] : [];
  });
