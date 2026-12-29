"use client";

import { SelectField, TextField } from "@/components/shared/Field";
import { FormDialog } from "@/components/shared/FormDialog";
import { currency } from "@/config/site";
import { useSession } from "@/core/session";
import { useApi } from "@/core/use-api";
import { api } from "@/types/api";
import type { Department, Employee } from "@/types/types";
import { text } from "@/utils/form";

export function EmployeeFormDialog({
  open,
  onOpenChange,
  employee,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee?: Employee;
}) {
  const { can } = useSession();
  const { data } = useApi<Department[]>(open ? "/api/departments" : null);
  const departments = data?.filter((item) => !employee || item.company_id === employee.company_id);
  const paysPeople = can("manage_salaries");

  const save = (form: FormData) => {
    const body = {
      firstname: text(form, "firstname"),
      lastname: text(form, "lastname"),
      email: text(form, "email"),
      phone: text(form, "phone"),
      job_title: text(form, "job_title"),
      department_id: text(form, "department_id"),
      age: Number(text(form, "age")),
      ...(paysPeople ? { salary: Number(text(form, "salary") || 0) } : {}),
    };
    return employee
      ? api.employees.update(employee.id, body)
      : api.employees.create({ ...body, username: text(form, "username"), password: String(form.get("password")) });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={employee ? `Edit ${employee.firstname} ${employee.lastname}` : "Add person"}
      description={employee ? undefined : "They start with the Employee role. Give more access from their page."}
      submitLabel={employee ? "Save person" : "Add person"}
      successMessage={employee ? "Person saved" : "Person added"}
      onSubmit={save}
      className="sm:max-w-xl"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="First name" name="firstname" required maxLength={80} defaultValue={employee?.firstname} />
        <TextField label="Last name" name="lastname" required maxLength={80} defaultValue={employee?.lastname} />
        <TextField label="Job title" name="job_title" maxLength={120} defaultValue={employee?.job_title} />
        <SelectField
          key={departments ? "ready" : "loading"}
          label="Department"
          name="department_id"
          required
          defaultValue={employee?.department_id ?? ""}
        >
          <option value="" disabled>
            Choose a department
          </option>
          {departments?.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name} ({department.building_name})
            </option>
          ))}
        </SelectField>
        <TextField label="Email" name="email" type="email" required maxLength={254} defaultValue={employee?.email} />
        <TextField label="Phone" name="phone" type="tel" maxLength={40} defaultValue={employee?.phone} />
        <TextField label="Age" name="age" type="number" required min={16} max={100} defaultValue={employee?.age} />
        {paysPeople && (
          <TextField
            label={`Salary (${currency})`}
            name="salary"
            type="number"
            min={0}
            step="any"
            defaultValue={employee?.salary ?? ""}
          />
        )}
        {!employee && (
          <>
            <TextField
              label="Username"
              name="username"
              required
              minLength={3}
              maxLength={40}
              autoComplete="off"
              hint="Letters, digits, dots, dashes."
            />
            <TextField
              label="First password"
              name="password"
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              hint="At least 8 characters. They can change it."
            />
          </>
        )}
      </div>
    </FormDialog>
  );
}
