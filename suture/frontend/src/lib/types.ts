import type * as G from "@/gen/types";

export * from "@/gen/types";
/** The gateway always sends these parts, so the pages don't have to ask. */
type Has<T, K extends keyof T> = Omit<T, K> & { [P in K]-?: NonNullable<T[P]> };

export type Role = "OWNER" | "MANAGER" | "CLINICIAN" | "FRONT_DESK" | "BILLER";
export type Area = "patients" | "schedule" | "clinical" | "billing" | "workforce" | "locations" | "intelligence" | "reports" | "admin";
export type Level = "view" | "edit";
export type Me = Omit<Has<G.Me, "user" | "organization">, "can"> & { can: Partial<Record<Area, Level>> };
export type State = { ready: boolean; organization: string; people: { name: string; email: string; role: Role }[] };

export type PatientFile = Has<G.PatientFile, "patient">;
export type VisitFile = Has<G.VisitFile, "visit" | "patient">;
export type ClinicFile = Has<G.ClinicFile, "clinic" | "now" | "before">;
export type StaffFile = Has<G.StaffFile, "member">;
export type ClaimFile = Has<G.ClaimFile, "claim">;
export type DepositFile = Has<G.DepositFile, "deposit">;
export type MoneyMonth = Has<G.MoneyMonth, "flow">;
export type FillPlan = Omit<G.FillPlan, "steps"> & { steps: Has<G.FillStep, "who" | "slot">[] };
/** Null where the role has no right. "missing" names the parts of a service that is down. */
export type Home = { money: MoneyMonth | null; pulse: G.Pulse | null; patients: G.PatientCounts | null; work: G.ClinicalWork | null; findings: G.Findings | null; missing: string[] };
export type Locations = { pulse: G.Pulse | null; money: MoneyMonth | null; missing: string[] };
export type Services = { since: string; services: { name: string; about: string; ok: boolean; ms: number }[]; links: { docs: string; traces: string; monitor: string } };
