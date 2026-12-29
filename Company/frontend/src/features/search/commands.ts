"use client";

import { CalendarPlus, LogOut, Moon, Plus, Sun, UserPlus, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";

import { navigation } from "@/config/navigation";
import { useNotify } from "@/core/notify";
import { useSession } from "@/core/session";
import { useTheme } from "@/core/use-theme";

export interface Command {
  id: string;
  group: "Go to" | "Do";
  label: string;
  icon: LucideIcon;
  /** Other words people may type for it. */
  words?: string;
  run: () => void;
}

/** Everything the reader can open or do from the command menu. */
export function useCommands(): Command[] {
  const router = useRouter();
  const notify = useNotify();
  const { session, can, signOut } = useSession();
  const { dark, toggle } = useTheme();

  const pages = navigation.flatMap((section) =>
    section.items
      .filter((item) => (!item.needs || can(item.needs)) && (!item.superOnly || session.is_super))
      .map<Command>(({ href, label, icon }) => ({
        id: href,
        group: "Go to",
        label,
        icon,
        words: section.label,
        run: () => router.push(href),
      })),
  );
  const actions: Array<Command | false> = [
    can("assign_tasks") && {
      id: "new-task",
      group: "Do",
      label: "Give out a new task",
      icon: Plus,
      words: "create add assign",
      run: () => router.push("/dashboard/tasks?new=1"),
    },
    can("manage_people") && {
      id: "new-person",
      group: "Do",
      label: "Add a person",
      icon: UserPlus,
      words: "create new employee hire",
      run: () => router.push("/dashboard/employees?new=1"),
    },
    {
      id: "time-off",
      group: "Do",
      label: "Ask for time off",
      icon: CalendarPlus,
      words: "vacation leave sick holiday new",
      run: () => router.push("/dashboard/time-off?new=1"),
    },
    {
      id: "theme",
      group: "Do",
      label: dark ? "Switch to light mode" : "Switch to dark mode",
      icon: dark ? Sun : Moon,
      words: "theme color",
      run: toggle,
    },
    {
      id: "sign-out",
      group: "Do",
      label: "Sign out",
      icon: LogOut,
      words: "log out leave",
      run: () => void signOut().catch((error) => notify.error("Couldn't sign out", error)),
    },
  ];
  return [...actions.filter((action) => action !== false), ...pages];
}
