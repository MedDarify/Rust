import type { LeaveKind, LeaveStatus, TaskPriority, TaskStatus } from "@/types/types";

export const TASK_STATUSES: TaskStatus[] = ["TODO", "IN_PROGRESS", "DONE"];
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  DONE: "Done",
};

export const TASK_PRIORITIES: TaskPriority[] = ["URGENT", "HIGH", "MEDIUM", "LOW"];
export const TASK_PRIORITY_LABEL: Record<TaskPriority, string> = {
  URGENT: "Urgent",
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};

export const LEAVE_KINDS: LeaveKind[] = ["VACATION", "SICK", "PERSONAL"];
export const LEAVE_KIND_LABEL: Record<LeaveKind, string> = {
  VACATION: "Vacation",
  SICK: "Sick leave",
  PERSONAL: "Personal",
};
export const LEAVE_STATUS_LABEL: Record<LeaveStatus, string> = {
  PENDING: "Waiting",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

export const PERMISSION_LABEL: Record<string, string> = {
  read_tasks: "See tasks",
  assign_tasks: "Give out tasks",
  manage_dept: "Manage departments",
  manage_company: "Edit company profile",
  manage_buildings: "Manage buildings",
  manage_people: "Manage people",
  manage_salaries: "Manage salaries",
  manage_roles: "Manage access",
  approve_leave: "Approve time off",
  view_analytics: "See analytics",
  view_activity: "See activity log",
};

export const ACTION_LABEL: Record<string, string> = {
  create: "Created",
  update: "Changed",
  delete: "Deleted",
  sign_in: "Signed in",
};

export const ENTITY_LABEL: Record<string, string> = {
  task: "Tasks",
  employee: "People",
  department: "Departments",
  building: "Buildings",
  company: "Company",
  role: "Access",
  leave: "Time off",
  session: "Sign-ins and passwords",
  demo: "Demo data",
};

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
