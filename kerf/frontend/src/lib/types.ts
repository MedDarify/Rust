import type { SignedIn, User } from "@/gen/kerf/identity";
import type * as I from "@/gen/kerf/identity";
import type * as P from "@/gen/kerf/production";
import type * as S from "@/gen/kerf/sales";
import type * as U from "@/gen/kerf/supply";
import type { Suggestion } from "@/gen/kerf/agents";

/**
 * What the back end sends. The shapes come from the same .proto files the services talk with,
 * so a field that changes there stops this build. Protobuf can't promise that an inner message
 * is there, so `Sure` marks the ones the server always sends.
 */
type Sure<T, K extends keyof T> = Omit<T, K> & { [P in K]-?: NonNullable<T[P]> };

export type Role = "ADMIN" | "PLANNER" | "OPERATOR" | "BUYER" | "QUALITY" | "SALES" | "FINANCE";
export type Area = "production" | "floor" | "inventory" | "purchasing" | "quality" | "sales" | "finance" | "analytics" | "agents" | "admin";
export type Level = "none" | "view" | "edit";
export type AgentKind = "SCHEDULER" | "BUYER" | "QUALITY" | "MAINTENANCE" | "ESTIMATOR";

export type Me = { user: User; company: I.Company; can: Record<Area, Level> };
export type State = I.Setup & { people: { name: string; email: string; role: Role; title: string }[] };
export type RoleTable = { areas: Area[]; roles: { role: Role; can: Record<Area, Level> }[] };
export type NewInvite = Sure<I.NewInvite, "invite">;
export type Services = {
  since: string;
  services: { name: string; does: string; address: string; ok: boolean; ms: number; calls: number; failed: number; average: number }[];
  links: { docs: string; traces: string | null; observe: boolean };
};

export type WorkOrderDetail = Sure<P.WorkOrderDetail, "order" | "estimate" | "actual">;
export type WorkCenterDetail = Sure<P.WorkCenterDetail, "center">;
export type JobCost = Sure<P.JobCost, "estimate" | "actual">;
export type ItemDetail = Sure<U.ItemDetail, "item">;
export type SupplierDetail = Sure<U.SupplierDetail, "supplier">;
export type CustomerDetail = Sure<S.CustomerDetail, "customer">;
export type ProductionSummary = Sure<P.ProductionSummary, "oee" | "costMix">;

/** A part of these pages is null when you may not see it, or when its service did not answer. Then `missing` names it. */
export type Home = { production: ProductionSummary | null; floor: P.Floor | null; supply: U.SupplySummary | null; sales: S.SalesSummary | null; agents: { suggestions: Suggestion[] } | null; missing: string[] };
export type Analytics = { production: P.ProductionAnalytics | null; supply: U.SupplyAnalytics | null; sales: S.SalesAnalytics | null; missing: string[] };
export type Live = { up: boolean; events: P.FloorEvent[] };
export type { SignedIn };
export type * from "@/gen/kerf/agents";
export type { Hit, Hits, Point } from "@/gen/kerf/common";
export type { Activity, ActivityPage, Company, Invite, InviteList, Session, SessionList, User, UserList } from "@/gen/kerf/identity";
export type { CenterLoad, Cost, Floor, FloorEvent, Inspection, InspectionList, Material, Measure, Ncr, NcrList, OeeDay, Operation, Output, ProductionAnalytics, Routing, RoutingList, Schedule, Ticket, TicketList, WorkCenter, WorkOrder, WorkOrderPage } from "@/gen/kerf/production";
export type { Customer, CustomerList, Invoice, InvoiceList, Line, NewLine, Order, OrderPage, Payment, PaymentList, Product, ProductList, Quote, QuoteList, SalesSummary } from "@/gen/kerf/sales";
export type { Item, ItemPage, Lot, LotList, Movement, MovementPage, PurchaseLine, PurchaseOrder, PurchaseOrderList, StockValue, Supplier, SupplierList } from "@/gen/kerf/supply";
