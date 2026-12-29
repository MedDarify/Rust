import type { Can } from "@/core/access";

/**
 * The roles as they are on a new installation, for the landing page. The real
 * ones live in the database (backend/migrations/0009_core_access.sql).
 */
export const ROLE_GUIDE: Array<{ name: string; label: string; text: string; permissions: Can[] }> = [
  {
    name: "company_admin",
    label: "Company admin",
    text: "Everything in their own company. This is you when you sign up.",
    permissions: [
      "read_tasks",
      "assign_tasks",
      "approve_leave",
      "manage_people",
      "manage_dept",
      "manage_buildings",
      "manage_salaries",
      "manage_roles",
      "manage_company",
      "view_analytics",
      "view_activity",
    ],
  },
  {
    name: "hr_manager",
    label: "HR manager",
    text: "Looks after people, their departments and their time off.",
    permissions: ["read_tasks", "assign_tasks", "approve_leave", "manage_people", "manage_dept", "view_analytics"],
  },
  {
    name: "finance_manager",
    label: "Finance manager",
    text: "Sets salaries and watches payroll.",
    permissions: ["read_tasks", "manage_salaries", "view_analytics"],
  },
  {
    name: "facility_manager",
    label: "Facility manager",
    text: "Runs the buildings and gives out the work in them.",
    permissions: ["read_tasks", "assign_tasks", "manage_buildings", "view_analytics"],
  },
  {
    name: "team_lead",
    label: "Team lead",
    text: "Gives out tasks and says yes or no to time off.",
    permissions: ["read_tasks", "assign_tasks", "approve_leave", "view_analytics"],
  },
  {
    name: "employee",
    label: "Employee",
    text: "Sees their own tasks and asks for time off.",
    permissions: ["read_tasks"],
  },
];
