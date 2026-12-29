import { ChartNoAxesColumn, type LucideIcon, MessagesSquare, Route, Send, TriangleAlert, Wrench } from "lucide-react";
import { cn } from "cn";
import { Orb } from "@/components/art/logo";

export const AGENTS: Record<string, { name: string; icon: LucideIcon }> = {
  ROUTE: { name: "Route Agent", icon: Route },
  DISPATCH: { name: "Dispatch Agent", icon: Send },
  EXCEPTION: { name: "Exception Agent", icon: TriangleAlert },
  CUSTOMER: { name: "Customer Agent", icon: MessagesSquare },
  FLEET: { name: "Fleet Agent", icon: Wrench },
  ANALYST: { name: "Analyst Agent", icon: ChartNoAxesColumn },
};
export const agentName = (key: string) => AGENTS[key]?.name ?? "Agent";

/** The black square with the sign of one agent. */
export function AgentMark({ agent, className }: { agent: string; className?: string }) {
  const Icon = AGENTS[agent]?.icon ?? Send;
  return <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-[10px] bg-ink text-sheet", className)}><Icon className="size-4" /></span>;
}
/** Marks what an agent said or did. */
export function ByAgent({ agent, children, className }: { agent?: string; children?: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex min-w-0 items-center gap-2 text-[0.8125rem] font-medium text-brand-ink", className)}><Orb className="size-5.5" /><span className="truncate">{children ?? agentName(agent ?? "")}</span></span>;
}
