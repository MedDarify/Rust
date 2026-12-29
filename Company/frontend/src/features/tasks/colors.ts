import type { TaskStatus } from "@/types/types";

/** One color per status, the same in every chart. */
export const STATUS_COLOR: Record<TaskStatus, string> = {
  TODO: "var(--chart-idle)",
  IN_PROGRESS: "var(--chart-2)",
  DONE: "var(--chart-5)",
};
