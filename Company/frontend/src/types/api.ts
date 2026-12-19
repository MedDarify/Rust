import type {
    Building,
    Company,
    Credentials,
    Department,
    Employee,
    Health,
    NewBuilding,
    NewCompany,
    NewDepartment,
    NewEmployee,
    NewTask,
    Permission,
    Role,
    Task,
} from "./types";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

export class ApiError extends Error {
    readonly status: number;

    constructor(status: number, message: string) {
        super(message);
        this.name = "ApiError";
        this.status = status;
    }
}

async function errorMessage(response: Response): Promise<string> {
    const fallback = response.statusText || `Request failed (${response.status})`;
    try {
        const text = await response.text();
        if (!text) return fallback;
        try {
            const data = JSON.parse(text) as { message?: unknown; error?: unknown };
            if (typeof data.message === "string") return data.message;
            if (typeof data.error === "string") return data.error;
        } catch {
            // Not JSON: use the raw text below.
        }
        return text;
    } catch {
        return fallback;
    }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set("Accept", "application/json");
    if (init.body && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
    }

    const response = await fetch(`${API_URL}${path}`, {
        ...init,
        headers,
        credentials: "include",
    });

    if (!response.ok) {
        throw new ApiError(response.status, await errorMessage(response));
    }
    if (response.status === 204) {
        return undefined as T;
    }
    return (await response.json()) as T;
}

function resource<T, C>(base: string) {
    return {
        list: () => request<T[]>(base),
        create: (body: C) =>
            request<T>(base, { method: "POST", body: JSON.stringify(body) }),
        remove: (id: string) => request<void>(`${base}/${id}`, { method: "DELETE" }),
    };
}

export const api = {
    health: () => request<Health>("/health"),
    companies: {
        ...resource<Company, NewCompany>("/api/companies"),
        get: (id: string) => request<Company>(`/api/companies/${id}`),
    },
    buildings: resource<Building, NewBuilding>("/api/buildings"),
    departments: resource<Department, NewDepartment>("/api/departments"),
    roles: { list: () => request<Role[]>("/api/roles") },
    permissions: { list: () => request<Permission[]>("/api/permissions") },
    employees: resource<Employee, NewEmployee>("/api/employees"),
    tasks: resource<Task, NewTask>("/api/tasks"),
};


export const auth = {
    login: (credentials: Credentials) =>
        request<Employee>("/api/auth/login", {
            method: "POST",
            body: JSON.stringify(credentials),
        }),
};