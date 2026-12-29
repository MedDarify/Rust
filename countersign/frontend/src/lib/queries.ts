"use client";

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { api, ApiError, query } from "./api";
import { can } from "./names";
import type * as T from "./types";

const useGet = <R,>(key: unknown[], path: string, options: { every?: number; keep?: boolean; enabled?: boolean } = {}) =>
  useQuery<R>({ queryKey: key, queryFn: () => api<R>(path), refetchInterval: options.every, placeholderData: options.keep ? keepPreviousData : undefined, enabled: options.enabled });

export const useMe = () => useGet<T.Me>(["me"], "/auth/me");
/** True when the signed-in person's role is high enough. */
export const useCan = (need: T.Role) => can(useMe().data?.role, need);

export const useHome = () => useGet<T.Home>(["home"], "/home", { every: 60_000 });
export const useBell = () => useGet<T.Bell>(["bell"], "/bell", { every: 45_000 });
export const useSlips = (done = false) => useGet<T.Slip[]>(["slips", done], `/decisions${done ? "?done=true" : ""}`, { every: 60_000 });
export const useSlip = (id: string | undefined) => useGet<T.SlipDetail>(["slip", id], `/decisions/${id}`, { enabled: !!id });

export type OrderFilter = { channel: string; status: string; q: string; page: number };
export const useOrders = (f: OrderFilter) => useGet<T.OrderPage>(["orders", f], `/orders${query(f)}`, { keep: true });
export const useOrderStats = () => useGet<T.OrderStats>(["order-stats"], "/orders/stats");
export const useOrder = (id: string) => useGet<T.OrderDetail>(["order", id], `/orders/${id}`);

export const useProducts = () => useGet<T.ProductRow[]>(["products"], "/products");
export type ProductDetail = {
  product: T.ProductRow;
  daily: number[];
  channels: { name: string; kind: T.ChannelKind; units: number; revenue_cents: number; fee_cents: number }[];
  purchase_orders: T.PurchaseOrder[];
  log: T.LogLine[];
  shelf: number[];
};
export const useProduct = (id: string) => useGet<ProductDetail>(["product", id], `/products/${id}`);
export const usePurchaseOrders = () => useGet<(T.PurchaseOrder & T.Art & { product: string })[]>(["purchase-orders"], "/purchase-orders");

export type CustomerPage = { customers: T.CustomerRow[]; totals: { n: number; spent: number; back: number; bought: number; quiet: number }; page: number; pages: number };
export const useCustomers = (f: { q: string; segment: string; page: number }) => useGet<CustomerPage>(["customers", f], `/customers${query(f)}`, { keep: true });
export type CustomerDetail = {
  customer: T.Customer;
  totals: T.CustomerRow;
  orders: { id: string; number: number; status: T.OrderStatus; total_cents: number; refunded_cents: number; placed_at: string; channel: T.ChannelKind; channel_name: string }[];
  liked: (T.Art & { id: string; name: string; units: number })[];
  messages: { id: string; subject: string; body: string; sent_by: string; created_at: string }[];
};
export const useCustomer = (id: string) => useGet<CustomerDetail>(["customer", id], `/customers/${id}`);
export const useSegments = () => useGet<T.Segment[]>(["segments"], "/segments");

export const useAgents = () => useGet<{ agent: T.Agent; stats: T.AgentStats }[]>(["agents"], "/agents");
export type AgentDetail = { agent: T.Agent; stats: T.AgentStats; log: T.LogLine[]; slips: T.Slip[]; days: { ago: number; n: number }[] };
export const useAgent = (kind: string) => useGet<AgentDetail>(["agent", kind], `/agents/${kind}`);

export const useChannels = () => useGet<{ channels: { channel: T.Channel; stats: T.ChannelStats }[]; available: { kind: T.ChannelKind; name: string; fee_bps: number }[] }>(["channels"], "/channels");
export type ChannelDetail = {
  channel: T.Channel;
  stats: T.ChannelStats;
  days: { cents: number; before_cents: number }[];
  listings: (T.Art & { id: string; name: string; price_cents: number; on_hand: number; units: number; revenue_cents: number; profit_cents: number })[];
};
export const useChannel = (id: string) => useGet<ChannelDetail>(["channel", id], `/channels/${id}`);

export const useAlerts = () => useGet<{ open: T.Alert[]; closed: T.Alert[] }>(["alerts"], "/alerts");
export const useReport = () => useGet<T.Report>(["insights"], "/insights");
export const useTeam = () =>
  useGet<{ people: { id: string; user_id: string; name: string; email: string; role: T.Role; created_at: string }[]; invites: { id: string; email: string; role: T.Role; invited_by: string; expires_at: string }[]; seats: number }>(["team"], "/team");
export const useKeys = (enabled: boolean) => useGet<{ id: string; name: string; prefix: string; last_used_at: string | null; created_at: string }[]>(["keys"], "/keys", { enabled });
export const useLog = (f: { who: string; changes: string; page: number }) => useGet<{ lines: T.LogLine[]; page: number; pages: number; total: number }>(["log", f], `/log${query(f)}`, { keep: true });
export type Hit = { id: string; title: string; sub: string };
export const useSearch = (q: string) => useGet<{ orders: Hit[]; products: Hit[]; customers: Hit[] }>(["search", q], `/search${query({ q })}`, { keep: true, enabled: q.trim().length > 1 });

type Method = "POST" | "PATCH" | "DELETE";
type Send = { path: string; method?: Method; body?: unknown };
/** Any change. All data on screen is read again afterwards, see providers.tsx. */
export const useSend = <R = unknown,>(options: { quiet?: boolean } = {}) =>
  useMutation<R, ApiError, Send>({ mutationFn: ({ path, method = "POST", body }) => api<R>(path, method, body), meta: { quiet: options.quiet } });
