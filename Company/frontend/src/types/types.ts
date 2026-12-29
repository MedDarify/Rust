export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type LeaveKind = "VACATION" | "SICK" | "PERSONAL";
export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export interface Health {
  status: string;
  database: string;
}

export interface Company {
  id: string;
  name: string;
  description: string;
  created_at: string;
  building_count: number;
  employee_count: number;
}

export interface Building {
  id: string;
  company_id: string;
  name: string;
  address: string;
  created_at: string;
  company_name: string;
  department_count: number;
  employee_count: number;
}

export interface Department {
  id: string;
  building_id: string;
  name: string;
  description: string;
  admin_id: string | null;
  manager_id: string | null;
  product_owner_id: string | null;
  created_at: string;
  company_id: string;
  building_name: string;
  admin_name: string | null;
  manager_name: string | null;
  product_owner_name: string | null;
  employee_count: number;
  open_task_count: number;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  created_at: string;
  permissions: string[];
  member_count: number;
}

export interface Permission {
  id: string;
  name: string;
  description: string;
  created_at: string;
}

export interface Employee {
  id: string;
  company_id: string;
  building_id: string;
  department_id: string;
  firstname: string;
  lastname: string;
  username: string;
  email: string;
  phone: string;
  job_title: string;
  age: number;
  /** Null when you are not allowed to see it. */
  salary: number | null;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  company_name: string;
  building_name: string;
  department_name: string;
  roles: string[];
  /** Given directly, on top of what the roles allow. */
  permissions: string[];
  open_task_count: number;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string | null;
  assigned_by: string;
  assigned_to: string;
  completed_at: string | null;
  updated_at: string;
  created_at: string;
  company_id: string;
  department_id: string;
  department_name: string;
  assigned_by_name: string;
  assigned_to_name: string;
}

export interface LeaveRequest {
  id: string;
  employee_id: string;
  kind: LeaveKind;
  status: LeaveStatus;
  start_date: string;
  end_date: string;
  reason: string;
  decided_at: string | null;
  created_at: string;
  company_id: string;
  department_id: string;
  employee_name: string;
  department_name: string;
  decided_by_name: string | null;
  can_decide: boolean;
}

export interface UserNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string;
  read_at: string | null;
  created_at: string;
}

export interface Session {
  employee: Employee;
  company: Company;
  permissions: string[];
  is_super: boolean;
}

export interface SearchHit {
  kind: "employee" | "task" | "department" | "building";
  id: string;
  title: string;
  detail: string;
}

/* Request bodies */

export interface NewCompany {
  name: string;
  description?: string;
}

export interface NewBuilding {
  company_id?: string;
  name: string;
  address?: string;
}

export interface NewDepartment {
  building_id: string;
  name: string;
  description?: string;
}

export interface DepartmentChanges extends Partial<NewDepartment> {
  admin_id?: string | null;
  manager_id?: string | null;
  product_owner_id?: string | null;
}

export interface NewEmployee {
  department_id: string;
  firstname: string;
  lastname: string;
  username: string;
  password: string;
  email: string;
  phone?: string;
  job_title?: string;
  age: number;
  salary?: number;
}

export interface EmployeeChanges extends Partial<Omit<NewEmployee, "username" | "password">> {
  is_active?: boolean;
}

export interface NewTask {
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  due_date?: string | null;
  assigned_to: string;
}

export interface NewLeave {
  kind: LeaveKind;
  start_date: string;
  end_date: string;
  reason?: string;
}

export interface Credentials {
  /** Username or email. */
  username: string;
  password: string;
}

export interface ProfileChanges {
  firstname?: string;
  lastname?: string;
  email?: string;
  phone?: string;
}
