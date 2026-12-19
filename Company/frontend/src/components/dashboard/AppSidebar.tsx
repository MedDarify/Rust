"use client";

import Link from "next/link";
import {
  Building2,
  ClipboardList,
  LayoutDashboard,
  Network,
  ShieldCheck,
  Users,
} from "lucide-react";

import LogoMark from "@/components/LogoMark";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

export type DashboardTab =
  | "overview"
  | "companies"
  | "buildings"
  | "departments"
  | "employees"
  | "tasks"
  | "roles";

const NAV_ITEMS: Array<{ id: DashboardTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "companies", label: "Companies", icon: Building2 },
  { id: "buildings", label: "Buildings", icon: Building2 },
  { id: "departments", label: "Departments", icon: Network },
  { id: "employees", label: "Employees", icon: Users },
  { id: "tasks", label: "Tasks", icon: ClipboardList },
  { id: "roles", label: "Roles & Permissions", icon: ShieldCheck },
];

interface AppSidebarProps {
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
}

export function AppSidebar({ activeTab, onSelectTab }: AppSidebarProps) {
  return (
    <Sidebar>
      <SidebarHeader className="border-b px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-display text-lg font-semibold">
          <LogoMark className="h-6 w-6" />
          <span>Company Hub</span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Management</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV_ITEMS.map((item) => (
                <SidebarMenuItem key={item.id}>
                  <SidebarMenuButton
                    isActive={activeTab === item.id}
                    onClick={() => onSelectTab(item.id)}
                  >
                    <item.icon className="size-4" />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}