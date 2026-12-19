"use client";

import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
    BarChart3,
    Bell,
    Building2,
    ClipboardList,
    Search,
    Users,
} from "lucide-react";

import ThemeToggle from "@/components/ThemeToggle";
import { AppSidebar, type DashboardTab } from "@/components/dashboard/AppSidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    ChartContainer,
    ChartLegend,
    ChartLegendContent,
    ChartTooltip,
    ChartTooltipContent,
    type ChartConfig,
} from "@/components/ui/chart";
import { Progress } from "@/components/ui/progress";
import {
    SidebarInset,
    SidebarProvider,
    SidebarTrigger,
} from "@/components/ui/sidebar";

interface Department {
    id: string;
    name: string;
    description: string;
}

interface Employee {
    id: string;
    firstname: string;
    lastname: string;
    email: string;
}

interface Task {
    id: string;
    title: string;
    description: string;
    status: "TODO" | "IN_PROGRESS" | "DONE";
    assigned_to: string;
    created_at: string;
}

const MOCK_BUILDINGS_COUNT = 2;

const MOCK_DEPARTMENTS: Department[] = [
    {
        id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1",
        name: "Engineering",
        description: "Backend, frontend, and DevOps",
    },
    {
        id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2",
        name: "Human Resources",
        description: "People ops and recruitment",
    },
    {
        id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3",
        name: "Finance",
        description: "Accounting and payroll",
    },
];

const MOCK_EMPLOYEES: Employee[] = [
    {
        id: "cccccccc-cccc-cccc-cccc-ccccccccccc1",
        firstname: "Karim",
        lastname: "Benali",
        email: "karim@atlastech.ma",
    },
    {
        id: "cccccccc-cccc-cccc-cccc-ccccccccccc2",
        firstname: "Salma",
        lastname: "Idrissi",
        email: "salma@atlastech.ma",
    },
    {
        id: "cccccccc-cccc-cccc-cccc-ccccccccccc3",
        firstname: "Youssef",
        lastname: "Alami",
        email: "youssef@atlastech.ma",
    },
];

const MOCK_TASKS: Task[] = [
    {
        id: "1",
        title: "Setup Axum routes",
        description: "Wire CRUD endpoints for all entities",
        status: "IN_PROGRESS",
        assigned_to: "cccccccc-cccc-cccc-cccc-ccccccccccc2",
        created_at: "2026-12-18T10:00:00Z",
    },
    {
        id: "2",
        title: "Onboard new hires",
        description: "Prepare contracts and equipment",
        status: "TODO",
        assigned_to: "cccccccc-cccc-cccc-cccc-ccccccccccc3",
        created_at: "2026-12-18T12:30:00Z",
    },
    {
        id: "3",
        title: "Configure Docker healthchecks",
        description: "Verify Postgres and backend startup order",
        status: "DONE",
        assigned_to: "cccccccc-cccc-cccc-cccc-ccccccccccc1",
        created_at: "2026-12-17T15:00:00Z",
    },
];

const CHART_DATA = [
    { week: "W1", opened: 8, completed: 5 },
    { week: "W2", opened: 12, completed: 9 },
    { week: "W3", opened: 10, completed: 11 },
    { week: "W4", opened: 15, completed: 12 },
    { week: "W5", opened: 14, completed: 13 },
    { week: "W6", opened: 18, completed: 15 },
    { week: "W7", opened: 16, completed: 17 },
    { week: "W8", opened: 19, completed: 18 },
];

const CHART_CONFIG = {
    opened: { label: "Opened", color: "hsl(var(--muted-foreground))" },
    completed: { label: "Completed", color: "var(--color-signal, #eab308)" },
} satisfies ChartConfig;

const STATUS_BADGE = {
    TODO: { label: "To do", variant: "outline" as const },
    IN_PROGRESS: { label: "In progress", variant: "default" as const },
    DONE: { label: "Done", variant: "secondary" as const },
};

export default function DashboardPage() {
    const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
    const departments = MOCK_DEPARTMENTS;
    const employees = MOCK_EMPLOYEES;
    const tasks = MOCK_TASKS;
    const buildingCount = MOCK_BUILDINGS_COUNT;

    const completionRate = useMemo(() => {
        if (tasks.length === 0) return 0;
        const done = tasks.filter((t) => t.status === "DONE").length;
        return Math.round((done / tasks.length) * 100);
    }, [tasks]);

    const stats = [
        {
            label: "Buildings",
            value: String(buildingCount),
            hint: "Across your company",
            icon: Building2,
        },
        {
            label: "Active tasks",
            value: String(tasks.filter((t) => t.status !== "DONE").length),
            hint: `${tasks.length} total tasks`,
            icon: ClipboardList,
        },
        {
            label: "Employees",
            value: String(employees.length),
            hint: `${departments.length} departments`,
            icon: Users,
        },
        {
            label: "Completion rate",
            value: `${completionRate}%`,
            hint: "Tasks marked done",
            icon: BarChart3,
        },
    ];

    return (
        <SidebarProvider>
            <AppSidebar activeTab={activeTab} onSelectTab={setActiveTab} />
            <SidebarInset className="min-w-0">
                <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b bg-background px-4 sm:px-6">
                    <SidebarTrigger aria-label="Toggle navigation" />
                    <h1 className="truncate text-lg font-semibold">
                        Welcome back{employees[0] ? `, ${employees[0].firstname}` : ""}
                    </h1>
                    <div className="ml-auto flex items-center gap-1">
                        <ThemeToggle />
                        <Button variant="ghost" size="icon" aria-label="Search">
                            <Search />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label="Notifications">
                            <Bell />
                        </Button>
                        <Avatar className="ml-1 size-8">
                            <AvatarFallback>
                                {employees[0]
                                    ? `${employees[0].firstname[0]}${employees[0].lastname[0]}`
                                    : "AD"}
                            </AvatarFallback>
                        </Avatar>
                    </div>
                </header>

                <main className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
                    {activeTab === "overview" ? (
                        <>
                            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                                {stats.map((stat) => (
                                    <Card key={stat.label}>
                                        <CardHeader className="flex flex-row items-center justify-between">
                                            <CardTitle className="text-sm font-medium">{stat.label}</CardTitle>
                                            <stat.icon aria-hidden className="size-5 text-muted-foreground" />
                                        </CardHeader>
                                        <CardContent>
                                            <p className="text-2xl font-semibold tabular-nums">{stat.value}</p>
                                            <p className="text-xs text-muted-foreground">{stat.hint}</p>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>

                            <Card>
                                <CardHeader>
                                    <CardTitle>Task throughput</CardTitle>
                                    <CardDescription>
                                        Tasks opened against tasks completed over the last eight weeks
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <ChartContainer config={CHART_CONFIG} className="h-64 w-full">
                                        <AreaChart
                                            data={CHART_DATA}
                                            margin={{ left: 4, right: 4, top: 8 }}
                                            accessibilityLayer
                                        >
                                            <defs>
                                                <linearGradient id="tasksCompleted" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="0%" stopColor="var(--color-completed)" stopOpacity={0.25} />
                                                    <stop offset="100%" stopColor="var(--color-completed)" stopOpacity={0.02} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid vertical={false} strokeDasharray="3 3" />
                                            <XAxis dataKey="week" tickLine={false} axisLine={false} tickMargin={8} />
                                            <YAxis tickLine={false} axisLine={false} width={32} />
                                            <ChartTooltip content={<ChartTooltipContent />} />
                                            <ChartLegend content={<ChartLegendContent />} />
                                            <Area
                                                dataKey="opened"
                                                type="monotone"
                                                stroke="var(--color-opened)"
                                                strokeDasharray="4 4"
                                                fill="none"
                                                strokeWidth={2}
                                            />
                                            <Area
                                                dataKey="completed"
                                                type="monotone"
                                                stroke="var(--color-completed)"
                                                fill="url(#tasksCompleted)"
                                                strokeWidth={2}
                                            />
                                        </AreaChart>
                                    </ChartContainer>
                                </CardContent>
                            </Card>

                            <div className="grid gap-6 lg:grid-cols-2">
                                <Card>
                                    <CardHeader>
                                        <CardTitle>Active tasks</CardTitle>
                                        <CardDescription>Current task progress (mock data)</CardDescription>
                                    </CardHeader>
                                    <CardContent className="flex flex-col gap-5">
                                        {tasks.map((task) => {
                                            const badge = STATUS_BADGE[task.status] ?? {
                                                label: task.status ?? "Unknown",
                                                variant: "outline" as const,
                                            };
                                            const progress =
                                                task.status === "DONE" ? 100 : task.status === "IN_PROGRESS" ? 55 : 15;
                                            return (
                                                <div key={task.id} className="flex flex-col gap-2">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <h3 className="truncate text-sm font-medium">{task.title}</h3>
                                                        <Badge variant={badge.variant}>{badge.label}</Badge>
                                                    </div>
                                                    <p className="text-xs text-muted-foreground">{task.description}</p>
                                                    <div className="flex items-center gap-3">
                                                        <Progress value={progress} aria-label={`${task.title} progress`} />
                                                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                                                            {progress}%
                                                        </span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </CardContent>
                                </Card>

                                <Card>
                                    <CardHeader>
                                        <CardTitle>Team members</CardTitle>
                                        <CardDescription>People currently in your company</CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <ol className="flex flex-col gap-4">
                                            {employees.map((emp) => (
                                                <li key={emp.id} className="flex items-start gap-3">
                                                    <Avatar className="size-8">
                                                        <AvatarFallback className="text-xs">
                                                            {emp.firstname[0]}
                                                            {emp.lastname[0]}
                                                        </AvatarFallback>
                                                    </Avatar>
                                                    <div className="min-w-0 flex-1">
                                                        <p className="text-sm font-medium leading-snug">
                                                            {emp.firstname} {emp.lastname}
                                                        </p>
                                                        <p className="text-xs text-muted-foreground">{emp.email}</p>
                                                    </div>
                                                </li>
                                            ))}
                                        </ol>
                                    </CardContent>
                                </Card>
                            </div>
                        </>
                    ) : (
                        <Card>
                            <CardHeader>
                                <CardTitle className="capitalize">{activeTab}</CardTitle>
                                <CardDescription>
                                    Mock view for {activeTab} — no route redirect yet.
                                </CardDescription>
                            </CardHeader>
                        </Card>
                    )}
                </main>
            </SidebarInset>
        </SidebarProvider>
    );
}