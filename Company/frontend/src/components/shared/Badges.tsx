import {
  Ban,
  Check,
  ChevronDown,
  ChevronsUp,
  ChevronUp,
  Circle,
  CircleCheck,
  CircleDashed,
  Clock,
  Equal,
  LoaderCircle,
  X,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { LEAVE_STATUS_LABEL, TASK_PRIORITY_LABEL, TASK_STATUS_LABEL } from "@/constant/labels";
import { cn } from "@/lib/utils";
import type { LeaveStatus, TaskPriority, TaskStatus } from "@/types/types";

// Always an icon and a word: the color is never the only sign.
function Mark({ icon: Icon, tone, look, children }: { icon: LucideIcon; tone?: string; look?: string; children: React.ReactNode }) {
  return (
    <Badge variant="outline" className={cn("h-6 border-input bg-card px-2.5", look)}>
      <Icon aria-hidden className={cn(!look && "text-muted-foreground", tone)} />
      {children}
    </Badge>
  );
}

/** The three states of work, everywhere in the app: light, black, green. */
const WORK = "border-transparent bg-work text-work-foreground";
const DONE = "border-transparent bg-brand text-brand-foreground";

const TASK: Record<TaskStatus, [LucideIcon, string?]> = {
  TODO: [CircleDashed],
  IN_PROGRESS: [LoaderCircle, WORK],
  DONE: [CircleCheck, DONE],
};
export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const [icon, look] = TASK[status];
  return <Mark icon={icon} look={look}>{TASK_STATUS_LABEL[status]}</Mark>;
}

const PRIORITY: Record<TaskPriority, [LucideIcon, string?]> = {
  URGENT: [ChevronsUp, "text-destructive"],
  HIGH: [ChevronUp, "text-foreground"],
  MEDIUM: [Equal],
  LOW: [ChevronDown],
};
export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const [icon, tone] = PRIORITY[priority];
  return <Mark icon={icon} tone={tone}>{TASK_PRIORITY_LABEL[priority]}</Mark>;
}

const LEAVE: Record<LeaveStatus, [LucideIcon, string?, string?]> = {
  PENDING: [Clock],
  APPROVED: [Check, undefined, DONE],
  REJECTED: [X, "text-destructive"],
  CANCELLED: [Ban],
};
export function LeaveStatusBadge({ status }: { status: LeaveStatus }) {
  const [icon, tone, look] = LEAVE[status];
  return <Mark icon={icon} tone={tone} look={look}>{LEAVE_STATUS_LABEL[status]}</Mark>;
}

export function AccountBadge({ active }: { active: boolean }) {
  return (
    <Mark icon={active ? Circle : Ban} tone={active ? "fill-good text-good" : undefined}>
      {active ? "Active" : "Deactivated"}
    </Mark>
  );
}
