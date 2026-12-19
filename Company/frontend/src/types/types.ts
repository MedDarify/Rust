export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";

export interface Health {
  status: string;
  database: string;
}

export interface Company {
  id: string;
  name: string;
  description: string;
  created_at: string;
}

export interface Building {
  id: string;
  company_id: string;
  name: string;
  address: string;
  created_at: string;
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
}

export interface Role {
  id: string;
  name: string;
  description: string;
  created_at: string;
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
  age: number;
  salary: number;
  created_at: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  assigned_by: string;
  assigned_to: string;
  created_at: string;
}

/* Request bodies */

export interface NewCompany {
  name: string;
  description?: string;
}

export interface NewBuilding {
  company_id: string;
  name: string;
  address?: string;
}

export interface NewDepartment {
  building_id: string;
  name: string;
  description?: string;
}

export interface NewEmployee {
  company_id: string;
  building_id: string;
  department_id: string;
  firstname: string;
  lastname: string;
  username: string;
  password: string;
  email: string;
  phone?: string;
  age: number;
  salary: number;
}

export interface NewTask {
  title: string;
  description?: string;
  status?: TaskStatus;
  assigned_by: string;
  assigned_to: string;
}

export interface Credentials {
  username: string;
  password: string;
}