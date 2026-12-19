import { api, ApiError } from "./api";
import type { Company, Employee } from "./types";

export interface RegisterInput {
    companyName: string;
    companyDescription: string;
    buildingName: string;
    buildingAddress: string;
    departmentName: string;
    firstname: string;
    lastname: string;
    username: string;
    email: string;
    phone: string;
    age: number;
    password: string;
}

export class RegistrationError extends Error {
    readonly status: number;
    readonly rolledBack: boolean;

    constructor(message: string, status: number, rolledBack: boolean) {
        super(message);
        this.name = "RegistrationError";
        this.status = status;
        this.rolledBack = rolledBack;
    }
}

const blankToUndefined = (value: string) => {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
};

export async function registerCompany(
    input: RegisterInput,
    onProgress: (message: string) => void,
): Promise<{ company: Company; admin: Employee }> {
    let company: Company | null = null;

    try {
        onProgress("Creating your company");
        company = await api.companies.create({
            name: input.companyName.trim(),
            description: blankToUndefined(input.companyDescription),
        });

        onProgress("Adding your first building");
        const building = await api.buildings.create({
            company_id: company.id,
            name: input.buildingName.trim(),
            address: blankToUndefined(input.buildingAddress),
        });

        onProgress("Adding your first department");
        const department = await api.departments.create({
            building_id: building.id,
            name: input.departmentName.trim(),
        });

        onProgress("Creating your admin account");
        const admin = await api.employees.create({
            company_id: company.id,
            building_id: building.id,
            department_id: department.id,
            firstname: input.firstname.trim(),
            lastname: input.lastname.trim(),
            username: input.username.trim(),
            email: input.email.trim(),
            phone: blankToUndefined(input.phone),
            age: input.age,
            salary: 0,
            password: input.password,
        });

        return { company, admin };
    } catch (error) {
        let rolledBack = true;
        if (company) {
            try {
                await api.companies.remove(company.id);
            } catch {
                rolledBack = false;
            }
        }
        if (error instanceof ApiError) {
            throw new RegistrationError(error.message, error.status, rolledBack);
        }
        throw error;
    }
}