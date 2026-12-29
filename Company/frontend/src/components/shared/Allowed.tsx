"use client";

import { Lock } from "lucide-react";

import type { Can } from "@/core/access";
import { useSession } from "@/core/session";
import { EmptyState } from "./States";

/** Shows a page only to people who may see it. The backend refuses the data either way. */
export function Allowed({
  needs,
  superOnly,
  children,
}: {
  needs?: Can;
  superOnly?: boolean;
  children: React.ReactNode;
}) {
  const { session, can } = useSession();
  if ((needs && !can(needs)) || (superOnly && !session.is_super)) {
    return (
      <EmptyState icon={Lock} title="You don't have access to this page">
        Ask an admin of {session.company.name} if you need it.
      </EmptyState>
    );
  }
  return children;
}
