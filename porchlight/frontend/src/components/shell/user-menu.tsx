"use client";

import { ChevronsUpDown, ExternalLink, LogOut, Moon, Sun, UserRound } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Face } from "@/components/shared/face";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useMe } from "@/lib/hooks";
import { useStoreDispatch } from "@/store";
import { api } from "@/store/api";

export function useLeave() {
  const [logout] = api.useLogoutMutation();
  const router = useRouter();
  const dispatch = useStoreDispatch();
  return async () => {
    await logout();
    router.replace("/login");
    dispatch(api.util.resetApiState());
  };
}
export function useNight() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  return { dark, turn: () => setTheme(dark ? "light" : "dark") };
}

export function UserMenu() {
  const me = useMe();
  const leave = useLeave();
  const { dark, turn } = useNight();
  if (!me) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="ring-focus flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left hover:bg-panel">
        <Face face={me.user.face} />
        <span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-sm font-semibold">{me.user.name}</span><span className="mt-0.5 block truncate text-xs text-soft">{me.shop.name}</span></span>
        <ChevronsUpDown aria-hidden className="size-4 text-soft" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-56">
        <DropdownMenuItem render={<Link href="/app/settings/me" />}><UserRound />My account</DropdownMenuItem>
        <DropdownMenuItem onClick={turn} closeOnClick={false}>{dark ? <Sun /> : <Moon />}{dark ? "Light colors" : "Dark colors"}</DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/chat" target="_blank" />}><ExternalLink />What customers see</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void leave()}><LogOut />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
