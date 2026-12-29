import type { Area, Role } from "@/lib/types";

/** One place for every word that stands for something the server sends. */
export type Tone = "good" | "warn" | "bad" | "info" | "plain" | "dark";
export type Named = { name: string; tone: Tone };

export const ROLES: Record<Role, { name: string; about: string }> = {
  OWNER: { name: "Owner", about: "Sees and changes everything" },
  MANAGER: { name: "Manager", about: "Runs the clinics, the calendar and the staff" },
  CLINICIAN: { name: "Clinician", about: "Sees patients, writes and signs notes" },
  FRONT_DESK: { name: "Front desk", about: "Books visits and checks patients in" },
  BILLER: { name: "Billing", about: "Sends claims and follows the money" },
};
export const AREAS: Record<Area, string> = { patients: "Patients", schedule: "Appointments", clinical: "Notes and results", billing: "Billing", workforce: "Staff and shifts", locations: "Clinics", intelligence: "Findings and questions", reports: "Reports", admin: "People and settings" };
/** The same table as in the gateway, for the page that explains the roles. O is owner and so on. */
export const RIGHTS: Record<Role, Partial<Record<Area, "view" | "edit">>> = {
  OWNER: { patients: "edit", schedule: "edit", clinical: "edit", billing: "edit", workforce: "edit", locations: "edit", intelligence: "edit", reports: "edit", admin: "edit" },
  MANAGER: { patients: "edit", schedule: "edit", billing: "view", workforce: "edit", locations: "edit", intelligence: "edit", reports: "edit" },
  CLINICIAN: { patients: "edit", schedule: "view", clinical: "edit", workforce: "view", locations: "view", intelligence: "view" },
  FRONT_DESK: { patients: "edit", schedule: "edit", locations: "view" },
  BILLER: { patients: "view", billing: "edit", locations: "view", intelligence: "view", reports: "view" },
};

export const PATIENTS: Record<string, Named> = { NEW: { name: "New", tone: "info" }, ACTIVE: { name: "Active", tone: "good" }, OVERDUE: { name: "Overdue", tone: "warn" }, QUIET: { name: "Not seen for a year", tone: "plain" } };
export const VISITS: Record<string, Named> = {
  BOOKED: { name: "Booked", tone: "plain" },
  ARRIVED: { name: "Waiting", tone: "warn" },
  IN_ROOM: { name: "In a room", tone: "info" },
  DONE: { name: "Finished", tone: "good" },
  NO_SHOW: { name: "Did not come", tone: "bad" },
  CANCELLED: { name: "Cancelled", tone: "plain" },
  LEFT: { name: "Left early", tone: "bad" },
};
/** Minutes and color of each kind of visit. */
export const KINDS: Record<string, { name: string; minutes: number; color: string }> = {
  FOLLOW_UP: { name: "Follow-up", minutes: 20, color: "var(--c1)" },
  CHECKUP: { name: "Yearly check-up", minutes: 30, color: "var(--c2)" },
  NEW_PATIENT: { name: "First visit", minutes: 40, color: "var(--c4)" },
  LAB: { name: "Lab", minutes: 20, color: "var(--c3)" },
  PROCEDURE: { name: "Procedure", minutes: 40, color: "var(--c5)" },
  IMAGING: { name: "Imaging", minutes: 30, color: "var(--soft)" },
};
export const kindName = (kind: string) => KINDS[kind]?.name ?? kind;
export const SOURCES: Record<string, string> = { PHONE: "Phone", ONLINE: "Online", REFERRAL: "Referral", WALK_IN: "Walk-in" };
export const SERVICES: Record<string, string> = { "V-20": "Follow-up visit", "V-30": "Yearly check-up", "V-40": "First visit", "L-10": "Blood panel", "P-15": "Joint injection", "I-71": "MRI of the knee", "I-72": "CT of the chest", "I-73": "MRI of the spine", "I-74": "Ultrasound" };
/** Color follows the payer on every chart. */
export const PAYERS: Record<string, { name: string; color: string }> = {
  CRESTLINE: { name: "Crestline Health", color: "var(--c1)" },
  MEDICARE: { name: "Medicare", color: "var(--c2)" },
  ADVANTAGE: { name: "Crestline Advantage", color: "var(--c3)" },
  MEDICAID: { name: "Medicaid", color: "var(--c4)" },
  SELF: { name: "Self-pay", color: "var(--c5)" },
};
export const payerName = (code: string) => PAYERS[code]?.name ?? code;
export const CLAIMS: Record<string, Named> = {
  DRAFT: { name: "Not sent", tone: "warn" },
  SENT: { name: "With the payer", tone: "info" },
  PAID: { name: "Paid", tone: "good" },
  DENIED: { name: "Refused", tone: "bad" },
  LEAVING: { name: "Appeal leaves soon", tone: "warn" },
  APPEALED: { name: "Appealed", tone: "info" },
  LOST: { name: "Written off", tone: "plain" },
};
export const DENIALS: Record<string, string> = { AUTH: "No approval number", MEMBER: "Member number not found", NOTE: "Payer asks for the visit note", COVER: "Service not covered", LATE: "Sent after the deadline" };
export const BATCHES: Record<string, Named> = { WAITING: { name: "Leaves soon", tone: "warn" }, SENT: { name: "Sent", tone: "good" }, UNDONE: { name: "Taken back", tone: "plain" } };
export const DEPOSITS: Record<string, Named> = { MATCHED: { name: "Matches", tone: "good" }, OFF: { name: "Doesn’t match", tone: "bad" }, SETTLED: { name: "Explained", tone: "plain" } };
export const INVOICES: Record<string, Named> = { OPEN: { name: "Open", tone: "info" }, PARTIAL: { name: "Partly paid", tone: "warn" }, PAID: { name: "Paid", tone: "good" }, OVERDUE: { name: "Overdue", tone: "bad" } };
export const METHODS: Record<string, string> = { CARD: "Card", CASH: "Cash", TRANSFER: "Bank transfer" };
export const JOBS: Record<string, string> = { PROVIDER: "Provider", NURSE: "Nurse", TECH: "Technician", DESK: "Front desk" };
export const LEAVE: Record<string, Named> = { ASKED: { name: "Asked", tone: "warn" }, YES: { name: "Approved", tone: "good" }, NO: { name: "Declined", tone: "plain" } };
export const NOTES: Record<string, Named> = { DRAFT: { name: "Draft", tone: "warn" }, SIGNED: { name: "Signed", tone: "good" } };
/** The light above each door, on the page and in the 3D clinic. */
export const ROOMS: Record<string, Named & { color: string }> = { BUSY: { name: "In use", tone: "info", color: "#3f6fc4" }, CLEANING: { name: "Being cleaned", tone: "warn", color: "#e0a02c" }, FREE: { name: "Free", tone: "good", color: "#3bb583" } };
export const LEVELS: Record<string, Named & { about: string }> = {
  MEASURED: { name: "Measured", tone: "good", about: "Counted from your own records" },
  LIKELY: { name: "Likely", tone: "warn", about: "Fits the numbers, but nobody wrote it down" },
  UNPROVEN: { name: "Not proven", tone: "plain", about: "A guess to test, not a fact" },
};
export const FINDINGS: Record<string, Named> = { OPEN: { name: "Waits for you", tone: "warn" }, DONE: { name: "Approved", tone: "good" }, DISMISSED: { name: "Dismissed", tone: "plain" }, GONE: { name: "Solved by itself", tone: "plain" } };
export const REPORTS: Record<string, Named> = { DRAFT: { name: "Draft", tone: "warn" }, APPROVED: { name: "Approved", tone: "good" } };
export const REPORT_KINDS: Record<string, { name: string; about: string }> = { MONTH: { name: "The month in one page", about: "Visits and money together, for the owners" }, MONEY: { name: "Money report", about: "What came in, what was refused, and why" }, VISITS: { name: "Visits report", about: "Who came, who didn’t, and how long they waited" } };

/** The page of a search hit. */
export const pageOf = ({ kind, id, title }: { kind: string; id: string; title: string }) => (kind === "claim" ? `/app/billing/claims/${id}` : kind === "invoice" ? `/app/billing/invoices?q=${encodeURIComponent(title)}` : `/app/patients/${id}`);
/** The page of a target such as "billing/appeals?clinic=…". */
export const targetPage = (target: string) => `/app/${target.replace(/^\/+/, "")}`;
/** Unknown words are shown as they are, so a new state on the server never breaks a page. */
export const named = (table: Record<string, Named>, key: string): Named => table[key] ?? { name: key, tone: "plain" };
export const picks = (table: Record<string, string | { name: string }>) => Object.entries(table).map(([value, v]) => ({ value, label: typeof v === "string" ? v : v.name }));
