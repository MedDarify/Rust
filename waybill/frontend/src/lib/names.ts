import type { Role } from "./types";

export type Tone = "good" | "warn" | "bad" | "brand" | "dark" | "plain" | "lime";
export type Named = { name: string; tone: Tone };
/** Looks a state up. An unknown one is shown as it is, so nothing ever disappears. */
export const named = (of: Record<string, Named>, key: string): Named => of[key] ?? { name: key.charAt(0) + key.slice(1).toLowerCase().replaceAll("_", " "), tone: "plain" };
export const picks = (of: Record<string, string | { name: string }>) => Object.entries(of).map(([value, x]) => ({ value, label: typeof x === "string" ? x : x.name }));

export const SHIPMENT: Record<string, Named> = {
  OPEN: { name: "Needs a driver", tone: "warn" },
  PLANNED: { name: "Planned", tone: "plain" },
  LOADING: { name: "Loading", tone: "brand" },
  MOVING: { name: "On the road", tone: "brand" },
  DELIVERED: { name: "Delivered", tone: "good" },
  CANCELLED: { name: "Cancelled", tone: "plain" },
  RISK: { name: "At risk", tone: "warn" },
  LATE: { name: "Late", tone: "bad" },
};
/** One word for a shipment: its state, or its trouble when it has one. */
export const stateOf = (x: { state: string; risk: string; onTime: boolean }) => (x.state === "MOVING" && x.risk !== "OK" ? x.risk : x.state === "DELIVERED" && !x.onTime ? "LATE_DONE" : x.state);
SHIPMENT.LATE_DONE = { name: "Delivered late", tone: "warn" };

export const DRIVER: Record<string, Named> = { DRIVING: { name: "Driving", tone: "brand" }, LOADING: { name: "Loading", tone: "brand" }, READY: { name: "Ready", tone: "good" }, RESTING: { name: "Resting", tone: "plain" }, OFF: { name: "Not working", tone: "warn" } };
export const VEHICLE: Record<string, Named> = { MOVING: { name: "On the road", tone: "brand" }, READY: { name: "Ready", tone: "good" }, SERVICE: { name: "In the workshop", tone: "warn" }, STOPPED: { name: "Stopped", tone: "bad" } };
export const CUSTOMER: Record<string, Named> = { ACTIVE: { name: "Active", tone: "good" }, NEW: { name: "New", tone: "brand" }, PAUSED: { name: "Paused", tone: "plain" } };
export const SEVERITY: Record<string, Named> = { CRITICAL: { name: "Critical", tone: "bad" }, HIGH: { name: "High", tone: "bad" }, MEDIUM: { name: "Medium", tone: "warn" }, LOW: { name: "Low", tone: "plain" } };
export const CASE: Record<string, Named> = { OPEN: { name: "Open", tone: "warn" }, WORKING: { name: "Working on it", tone: "brand" }, WAITING: { name: "Waiting for an answer", tone: "plain" }, RESOLVED: { name: "Closed", tone: "good" } };
export const TROUBLE: Record<string, string> = { LATE: "Late", COLD: "Temperature", PAPER: "Papers", DAMAGE: "Damage", BREAKDOWN: "Breakdown", REFUSED: "Refused", OTHER: "Something else" };
export const PAPER: Record<string, string> = { ORDER: "Transport order", NOTE: "Delivery note", PROOF: "Signed delivery note", INVOICE: "Invoice", TEMPERATURE: "Temperature record", LICENCE: "Licence" };
export const PAPER_STATE: Record<string, Named> = { READY: { name: "Ready", tone: "good" }, CHECK: { name: "Please check", tone: "warn" }, MISSING: { name: "Missing", tone: "bad" }, ASKED: { name: "Asked the driver", tone: "brand" } };
export const PROPOSAL: Record<string, Named> = { WAITING: { name: "Waits for you", tone: "warn" }, APPROVED: { name: "Approved", tone: "good" }, AUTO: { name: "Done alone", tone: "brand" }, DISMISSED: { name: "Dismissed", tone: "plain" }, GONE: { name: "No longer needed", tone: "plain" }, FAILED: { name: "Did not work", tone: "bad" } };
export const SERVICE: Record<string, string> = { SERVICE: "Regular service", BRAKES: "New brake pads", TYRES: "New tyres", CHECK: "Workshop check", FRIDGE: "Fridge unit service" };
export const AREAS: Record<string, string> = { shipments: "Shipments", dispatch: "Dispatch", routes: "Routes", roads: "Roads", exceptions: "Exceptions", inbox: "Inbox", customers: "Customers", papers: "Documents", fleet: "Fleet", agents: "Agents", settings: "Settings" };

/** From quiet to independent. */
export const LEVELS: { key: string; name: string; note: string }[] = [
  { key: "OBSERVE", name: "Only watch", note: "It looks, and says nothing." },
  { key: "RECOMMEND", name: "Recommend", note: "It says what it would do. You do it." },
  { key: "DRAFT", name: "Prepare", note: "It prepares everything. You send it." },
  { key: "APPROVE", name: "Ask first", note: "It acts after your yes." },
  { key: "AUTO", name: "Act alone", note: "It acts inside the limit, and asks for the rest." },
];
export const levelName = (key: string) => LEVELS.find((l) => l.key === key)?.name ?? key;

export const ROLES: Record<Role, { name: string; about: string }> = {
  OWNER: { name: "Owner", about: "May do everything, also accounts and agents" },
  DISPATCH: { name: "Dispatcher", about: "Plans loads, drivers and routes, and closes cases" },
  FLEET: { name: "Fleet manager", about: "Looks after trucks and drivers" },
  CUSTOMERS: { name: "Customer service", about: "Looks after customers, messages and cases" },
  VIEWER: { name: "Viewer", about: "Sees everything, changes nothing" },
};

/** The page behind something that was found or logged. */
export function pageOf(kind: string, id: string) {
  switch (kind) {
    case "shipment": return `/app/shipments/${id}`;
    case "customer": return `/app/customers/${id}`;
    case "driver": return `/app/drivers/${id}`;
    case "vehicle": return `/app/vehicles/${id}`;
    case "exception": return `/app/exceptions/${id}`;
    case "thread": return `/app/inbox?t=${id}`;
    default: return "/app";
  }
}
/** The same, when only the number is known. */
export function pageOfId(id: string): string | undefined {
  if (/^WB-\d+$/.test(id)) return pageOf("shipment", id);
  if (/^EX-\d+$/.test(id)) return pageOf("exception", id);
  if (/^D-\d+$/.test(id)) return pageOf("driver", id);
  if (/^T-\d+$/.test(id)) return pageOf("vehicle", id);
  if (/^[A-Z]{5,9}$/.test(id)) return `/app/agents/${id.toLowerCase()}`;
  return undefined;
}
