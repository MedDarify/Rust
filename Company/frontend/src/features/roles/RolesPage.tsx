"use client";

import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { PageHeader } from "@/components/shared/PageHeader";
import { PersonAvatar } from "@/components/shared/Person";
import { ErrorState, LoadingRows } from "@/components/shared/States";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PERMISSION_LABEL } from "@/constant/labels";
import { useNotify } from "@/core/notify";
import { useSession } from "@/core/session";
import { useApi, useRefresh } from "@/core/use-api";
import { api } from "@/types/api";
import type { Employee, Permission, Role } from "@/types/types";
import { plural, roleLabel } from "@/utils/format";

const FACES = 5;

export function RolesPage() {
  const { session, can } = useSession();
  const roles = useApi<Role[]>("/api/roles");
  const permissions = useApi<Permission[]>("/api/permissions");
  const { data: people } = useApi<Employee[]>("/api/employees");
  const [busy, setBusy] = useState(false);
  const notify = useNotify();
  const refresh = useRefresh();

  const error = roles.error ?? permissions.error;
  if (error && !(roles.data && permissions.data)) {
    return <ErrorState error={error} onRetry={() => (roles.mutate(), permissions.mutate())} />;
  }
  if (!roles.data || !permissions.data) return <LoadingRows />;

  const toggle = async (role: Role, permission: string) => {
    const names = role.permissions.includes(permission)
      ? role.permissions.filter((name) => name !== permission)
      : [...role.permissions, permission];
    setBusy(true);
    try {
      await api.roles.setPermissions(role.id, names);
      notify.success(`${roleLabel(role.name)} updated`);
    } catch (cause) {
      notify.error(`Couldn't update ${roleLabel(role.name)}`, cause);
    } finally {
      await refresh();
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="Roles and access"
        description={
          can("manage_roles")
            ? "To change what one person can do, open their page and choose Access."
            : "What each role can do, and who has it."
        }
      />
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {roles.data.map((role) => {
          const members = people?.filter((person) => person.roles.includes(role.name)) ?? [];
          return (
            <li key={role.id} className="flex min-h-44 flex-col rounded-2xl bg-card p-5">
              <h2 className="font-display text-xl font-medium">{roleLabel(role.name)}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{role.description}</p>
              <div className="mt-auto flex items-center gap-2 pt-4 text-sm">
                <span className="flex -space-x-1">
                  {members.slice(0, FACES).map((person) => (
                    <Link
                      key={person.id}
                      href={`/dashboard/employees/${person.id}`}
                      aria-label={`${person.firstname} ${person.lastname}`}
                      title={`${person.firstname} ${person.lastname}`}
                      className="rounded-full ring-2 ring-card outline-none focus-visible:ring-ring"
                    >
                      <PersonAvatar name={`${person.firstname} ${person.lastname}`} className="size-7" />
                    </Link>
                  ))}
                </span>
                {plural(role.member_count, "person", "people")}
              </div>
            </li>
          );
        })}
      </ul>

      <section aria-label="What each role can do" className="overflow-hidden rounded-2xl bg-card">
        <div className="p-5 pb-3">
          <h2 className="font-display text-xl font-medium tracking-tight">What each role can do</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {session.is_super ? "Changes apply to every company, right away." : "Only a super admin can change this."}
          </p>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="px-5">Permission</TableHead>
              {roles.data.map((role) => (
                <TableHead key={role.id} className="text-center">
                  {roleLabel(role.name)}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {permissions.data.map((permission) => (
              <TableRow key={permission.id}>
                <TableCell className="px-5">
                  <span className="font-medium">{PERMISSION_LABEL[permission.name] ?? permission.name}</span>
                  <span className="block text-xs text-muted-foreground">{permission.description}</span>
                </TableCell>
                {roles.data?.map((role) => {
                  const allowed = role.permissions.includes(permission.name);
                  const label = `${roleLabel(role.name)}: ${PERMISSION_LABEL[permission.name] ?? permission.name}`;
                  return (
                    <TableCell key={role.id} className="text-center">
                      {session.is_super && role.name !== "super_admin" ? (
                        <input
                          type="checkbox"
                          aria-label={label}
                          checked={allowed}
                          disabled={busy}
                          onChange={() => toggle(role, permission.name)}
                          className="size-4 cursor-pointer accent-foreground"
                        />
                      ) : (
                        <span role="img" aria-label={`${label}, ${allowed ? "yes" : "no"}`} className="inline-flex">
                          {allowed ? (
                            <Check aria-hidden className="size-4 text-good" />
                          ) : (
                            <Minus aria-hidden className="size-4 text-muted-foreground/60" />
                          )}
                        </span>
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
