import { request } from "@/core/http";
import type { RegisterInput } from "./register";
import type {
  Building,
  Company,
  Credentials,
  Department,
  DepartmentChanges,
  Employee,
  EmployeeChanges,
  LeaveRequest,
  LeaveStatus,
  NewBuilding,
  NewCompany,
  NewDepartment,
  NewEmployee,
  NewLeave,
  NewTask,
  ProfileChanges,
  Role,
  Task,
} from "./types";

export { API_URL, ApiError } from "@/core/http";

const send = <T>(method: string, path: string, body?: unknown) =>
  request<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

function resource<T, New, Changes = Partial<New>>(base: string) {
  return {
    create: (body: New) => send<T>("POST", base, body),
    update: (id: string, body: Changes) => send<T>("PATCH", `${base}/${id}`, body),
    remove: (id: string) => send<void>("DELETE", `${base}/${id}`),
  };
}

/** Changes. Reading goes through `useApi` in core/use-api.ts. */
export const api = {
  companies: resource<Company, NewCompany>("/api/companies"),
  buildings: resource<Building, NewBuilding>("/api/buildings"),
  departments: resource<Department, NewDepartment, DepartmentChanges>("/api/departments"),
  employees: {
    ...resource<Employee, NewEmployee, EmployeeChanges>("/api/employees"),
    setRoles: (id: string, names: string[]) =>
      send<Employee>("PUT", `/api/employees/${id}/roles`, { names }),
    setPermissions: (id: string, names: string[]) =>
      send<Employee>("PUT", `/api/employees/${id}/permissions`, { names }),
  },
  roles: {
    setPermissions: (id: string, names: string[]) =>
      send<Role>("PUT", `/api/roles/${id}/permissions`, { names }),
  },
  tasks: resource<Task, NewTask>("/api/tasks"),
  leave: {
    create: (body: NewLeave) => send<LeaveRequest>("POST", "/api/leave", body),
    decide: (id: string, status: LeaveStatus) =>
      send<LeaveRequest>("PATCH", `/api/leave/${id}`, { status }),
  },
  notifications: {
    markRead: (id: string) => send<void>("POST", `/api/notifications/${id}/read`),
    markAllRead: () => send<void>("POST", "/api/notifications/read"),
  },
};

export const auth = {
  login: (credentials: Credentials) => send<void>("POST", "/api/auth/login", credentials),
  register: (input: RegisterInput) => send<void>("POST", "/api/auth/register", input),
  logout: () => send<void>("POST", "/api/auth/logout"),
  updateProfile: (changes: ProfileChanges) => send<Employee>("PATCH", "/api/auth/me", changes),
  changePassword: (current_password: string, new_password: string) =>
    send<void>("PUT", "/api/auth/password", { current_password, new_password }),
};
