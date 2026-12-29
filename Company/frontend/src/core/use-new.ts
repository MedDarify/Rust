"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * Whether the page's "new" form is open. It lives in the address (`?new=1`), so
 * the command menu can open a form from any page.
 */
export function useNew(): [boolean, (open: boolean) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const setOpen = (open: boolean) => {
    const next = new URLSearchParams(params);
    if (open) next.set("new", "1");
    else next.delete("new");
    router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
  };
  return [params.has("new"), setOpen];
}
