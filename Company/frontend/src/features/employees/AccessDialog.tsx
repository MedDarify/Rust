"use client";

import { FormDialog } from "@/components/shared/FormDialog";
import { PERMISSION_LABEL } from "@/constant/labels";
import { useSession } from "@/core/session";
import { useApi } from "@/core/use-api";
import { api } from "@/types/api";
import type { Employee, Permission, Role } from "@/types/types";
import { roleLabel } from "@/utils/format";

/** Roles first; single permissions for the exceptions. */
export function AccessDialog({
  open,
  onOpenChange,
  employee,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee;
}) {
  const { session } = useSession();
  const { data: roles } = useApi<Role[]>(open ? "/api/roles" : null);
  const { data: permissions } = useApi<Permission[]>(open ? "/api/permissions" : null);
  const ready = !!roles && !!permissions;

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Access for ${employee.firstname}`}
      description="Changes work at once, without signing in again."
      submitLabel="Save access"
      successMessage="Access saved"
      onSubmit={async (form) => {
        if (!ready) throw new Error("Still loading. Try again in a moment.");
        await api.employees.setRoles(employee.id, form.getAll("role").map(String));
        await api.employees.setPermissions(employee.id, form.getAll("permission").map(String));
      }}
    >
      {ready ? (
        <>
          <fieldset>
            <legend className="mb-2 font-medium">Roles</legend>
            <div className="flex flex-col gap-1">
              {roles
                .filter((role) => role.name !== "super_admin" || session.is_super)
                .map((role) => (
                  <Choice
                    key={role.id}
                    name="role"
                    value={role.name}
                    checked={employee.roles.includes(role.name)}
                    label={roleLabel(role.name)}
                    detail={role.description}
                  />
                ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 font-medium">Extra permissions</legend>
            <div className="grid gap-1 sm:grid-cols-2">
              {permissions.map((permission) => (
                <Choice
                  key={permission.id}
                  name="permission"
                  value={permission.name}
                  checked={employee.permissions.includes(permission.name)}
                  label={PERMISSION_LABEL[permission.name] ?? permission.name}
                />
              ))}
            </div>
          </fieldset>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Loading roles</p>
      )}
    </FormDialog>
  );
}

function Choice({
  name,
  value,
  checked,
  label,
  detail,
}: {
  name: string;
  value: string;
  checked: boolean;
  label: string;
  detail?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-muted">
      <input
        type="checkbox"
        name={name}
        value={value}
        defaultChecked={checked}
        className="mt-0.5 size-4 accent-foreground"
      />
      <span className="text-sm">
        {label}
        {detail && <span className="block text-xs text-muted-foreground">{detail}</span>}
      </span>
    </label>
  );
}
