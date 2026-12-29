"use client";

import { navigation, type NavGroup } from "@/config/navigation";
import { useSession } from "@/core/session";

/** The pages this person may open, without empty groups. */
export function useMenu(): NavGroup[] {
  const { session, can } = useSession();
  return navigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => (!item.needs || can(item.needs)) && (!item.superOnly || session.is_super)),
    }))
    .filter((group) => group.items.length > 0);
}
