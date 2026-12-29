"use client";

import useSWR, { useSWRConfig, type SWRConfiguration } from "swr";

import { request, withQuery, type ApiError, type Query } from "./http";
import { useSession } from "./session";

/**
 * Reads from the API for the company being viewed. Pass `null` to wait, for
 * example when the reader isn't allowed to see something.
 */
export function useApi<T>(
  path: string | null,
  query: Query = {},
  options: SWRConfiguration<T, ApiError> = {},
) {
  const { companyId } = useSession();
  const key = path && withQuery(path, { ...query, company_id: companyId });
  return useSWR<T, ApiError>(key, request, { keepPreviousData: true, ...options });
}

/** After a change, reloads everything on screen that might show it. */
export function useRefresh() {
  const { mutate } = useSWRConfig();
  return () => mutate((key) => typeof key === "string" && key.startsWith("/api/"));
}
