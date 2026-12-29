import type { Session } from "@/types/types";

/** Names from the backend's `permissions` table (backend/src/core/access.rs). */
export type Can =
  | "read_tasks"
  | "assign_tasks"
  | "manage_dept"
  | "manage_company"
  | "manage_buildings"
  | "manage_people"
  | "manage_salaries"
  | "manage_roles"
  | "approve_leave"
  | "view_analytics"
  | "view_activity";

/**
 * Decides what to show. The backend checks every request again, so hiding a
 * button here is for clarity, not for protection.
 */
export function can(session: Session, action: Can): boolean {
  return session.permissions.includes(action);
}
