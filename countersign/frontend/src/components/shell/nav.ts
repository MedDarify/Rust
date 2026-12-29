import { Bell, Boxes, ChartNoAxesCombined, House, PenLine, Settings, ShoppingCart, Store, Users, Workflow, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; name: string; icon: LucideIcon; badge?: "waiting" | "alerts" };
export const NAV: NavItem[][] = [
  [
    { href: "/app", name: "Home", icon: House },
    { href: "/app/approvals", name: "Approvals", icon: PenLine, badge: "waiting" },
    { href: "/app/alerts", name: "Alerts", icon: Bell, badge: "alerts" },
  ],
  [
    { href: "/app/orders", name: "Orders", icon: ShoppingCart },
    { href: "/app/products", name: "Products", icon: Boxes },
    { href: "/app/customers", name: "Customers", icon: Users },
  ],
  [
    { href: "/app/agents", name: "Agents", icon: Workflow },
    { href: "/app/channels", name: "Channels", icon: Store },
    { href: "/app/insights", name: "Insights", icon: ChartNoAxesCombined },
    { href: "/app/settings", name: "Settings", icon: Settings },
  ],
];
export const isHere = (path: string, href: string) => (href === "/app" ? path === href : path === href || path.startsWith(`${href}/`));
