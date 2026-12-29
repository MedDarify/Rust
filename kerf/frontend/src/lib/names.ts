import { Calculator, CalendarClock, Microscope, ShoppingCart, Wrench, type LucideIcon } from "lucide-react";
import type { AgentKind, Area, Role } from "@/lib/types";

/** One place for every word that stands for something the server sends. */
export type Tone = "good" | "warn" | "bad" | "info" | "plain" | "dark";
export type Named = { name: string; tone: Tone };

export const ROLES: Record<Role, { name: string; about: string }> = {
  ADMIN: { name: "Admin", about: "Sees and changes everything" },
  PLANNER: { name: "Planner", about: "Plans work orders and the schedule" },
  OPERATOR: { name: "Operator", about: "Runs machines and reports parts" },
  BUYER: { name: "Buyer", about: "Looks after stock and purchase orders" },
  QUALITY: { name: "Quality", about: "Measures parts and decides about bad ones" },
  SALES: { name: "Sales", about: "Quotes, orders and customers" },
  FINANCE: { name: "Finance", about: "Invoices, payments and job costs" },
};
export const AREAS: Record<Area, string> = { production: "Work orders and schedule", floor: "Shop floor and maintenance", inventory: "Inventory", purchasing: "Purchasing", quality: "Quality", sales: "Sales", finance: "Finance", analytics: "Analytics", agents: "Agents", admin: "Settings" };

export const WORK: Record<string, Named> = {
  PLANNED: { name: "Planned", tone: "plain" },
  RELEASED: { name: "Released", tone: "info" },
  RUNNING: { name: "Running", tone: "good" },
  HOLD: { name: "On hold", tone: "warn" },
  DONE: { name: "Done", tone: "dark" },
  CANCELLED: { name: "Cancelled", tone: "plain" },
};
export const PRIORITIES: Record<string, Named> = { LOW: { name: "Low", tone: "plain" }, NORMAL: { name: "Normal", tone: "plain" }, HIGH: { name: "High", tone: "warn" }, RUSH: { name: "Rush", tone: "bad" } };
export const STEPS: Record<string, Named> = { WAITING: { name: "Waiting", tone: "plain" }, READY: { name: "Ready", tone: "info" }, RUNNING: { name: "Running", tone: "good" }, DONE: { name: "Done", tone: "dark" } };
/** `color` is the light above the machine, on the page and in the 3D hall. */
export const MACHINES: Record<string, Named & { color: string }> = {
  RUNNING: { name: "Running", tone: "good", color: "#a8d60f" },
  SETUP: { name: "Setting up", tone: "info", color: "#35a7b8" },
  IDLE: { name: "Idle", tone: "plain", color: "#a9a99c" },
  DOWN: { name: "Stopped", tone: "bad", color: "#e5483d" },
};
export const KINDS: Record<string, string> = { MILL: "Milling", LATHE: "Turning", LASER: "Laser cutting", BRAKE: "Bending", WELD: "Welding", PAINT: "Coating", ASSEMBLY: "Assembly", INSPECT: "Measuring" };
export const INSPECTIONS: Record<string, Named> = { PENDING: { name: "To measure", tone: "warn" }, PASSED: { name: "Passed", tone: "good" }, FAILED: { name: "Failed", tone: "bad" } };
export const INSPECTION_KINDS: Record<string, string> = { FIRST_ARTICLE: "First part", IN_PROCESS: "In process", FINAL: "Final" };
export const SEVERITIES: Record<string, Named> = { LOW: { name: "Low", tone: "plain" }, MINOR: { name: "Minor", tone: "plain" }, NORMAL: { name: "Normal", tone: "warn" }, HIGH: { name: "High", tone: "bad" }, MAJOR: { name: "Major", tone: "bad" } };
export const DISPOSITIONS: Record<string, string> = { REWORK: "Rework the parts", SCRAP: "Scrap the parts", USE_AS_IS: "Use them as they are", RETURN: "Return them to the supplier" };
export const TICKETS: Record<string, Named> = { OPEN: { name: "Reported", tone: "bad" }, STARTED: { name: "In repair", tone: "warn" }, DONE: { name: "Fixed", tone: "good" } };
export const ITEMS: Record<string, string> = { RAW: "Raw material", PART: "Bought part", CONSUMABLE: "Consumable", FINISHED: "Finished good" };
export const LEVELS: Record<string, Named> = { OK: { name: "Enough", tone: "good" }, LOW: { name: "Low", tone: "warn" }, OUT: { name: "Out", tone: "bad" } };
export const LOTS: Record<string, Named> = { OK: { name: "Free to use", tone: "good" }, HOLD: { name: "On hold", tone: "warn" } };
export const MOVES: Record<string, Named> = {
  RECEIVE: { name: "Received", tone: "good" },
  ISSUE: { name: "Used", tone: "plain" },
  PRODUCE: { name: "Made", tone: "good" },
  SHIP: { name: "Shipped", tone: "dark" },
  RETURN: { name: "Returned", tone: "info" },
  ADJUST: { name: "Counted", tone: "warn" },
};
export const PURCHASES: Record<string, Named> = {
  DRAFT: { name: "Draft", tone: "plain" },
  SENT: { name: "Sent", tone: "info" },
  PARTIAL: { name: "Partly here", tone: "warn" },
  RECEIVED: { name: "Received", tone: "good" },
  CANCELLED: { name: "Cancelled", tone: "plain" },
};
export const QUOTES: Record<string, Named> = {
  DRAFT: { name: "Draft", tone: "plain" },
  SENT: { name: "Sent", tone: "info" },
  WON: { name: "Won", tone: "good" },
  LOST: { name: "Lost", tone: "bad" },
  EXPIRED: { name: "Out of date", tone: "plain" },
};
export const ORDERS: Record<string, Named> = {
  OPEN: { name: "New", tone: "info" },
  MAKING: { name: "In production", tone: "warn" },
  READY: { name: "Ready to ship", tone: "good" },
  SHIPPED: { name: "Shipped", tone: "dark" },
  CANCELLED: { name: "Cancelled", tone: "plain" },
};
export const INVOICES: Record<string, Named> = {
  OPEN: { name: "Open", tone: "info" },
  PARTIAL: { name: "Partly paid", tone: "warn" },
  PAID: { name: "Paid", tone: "good" },
  OVERDUE: { name: "Overdue", tone: "bad" },
};
export const METHODS: Record<string, string> = { TRANSFER: "Bank transfer", CARD: "Card", CHECK: "Check" };
export const SUGGESTIONS: Record<string, Named> = {
  PENDING: { name: "Waits for you", tone: "warn" },
  DONE: { name: "Approved", tone: "good" },
  REJECTED: { name: "Rejected", tone: "plain" },
  EXPIRED: { name: "Out of date", tone: "plain" },
  FAILED: { name: "Did not work", tone: "bad" },
};
/** `area` is the right you need to approve what the agent suggests. The same table is in the gateway. */
export const AGENTS: Record<AgentKind, { name: string; icon: LucideIcon; area: Area; about: string; limit?: string }> = {
  SCHEDULER: { name: "Scheduler", icon: CalendarClock, area: "production", about: "Moves steps away from machines that stand still or are too full, so orders leave on time." },
  BUYER: { name: "Buyer", icon: ShoppingCart, area: "purchasing", about: "Orders material before a shelf runs empty, from the supplier who brings it.", limit: "Largest order it may send alone" },
  QUALITY: { name: "Quality", icon: Microscope, area: "quality", about: "Opens a quality report when an order scraps more parts than usual." },
  MAINTENANCE: { name: "Maintenance", icon: Wrench, area: "floor", about: "Asks for a repair when a machine keeps stopping for the same reason." },
  ESTIMATOR: { name: "Estimator", icon: Calculator, area: "sales", about: "Raises a list price when a product costs more to make than its estimate said.", limit: "Largest price change it may make alone" },
};
export const agentOf = (kind: string) => AGENTS[kind as AgentKind] ?? AGENTS.SCHEDULER;

const PAGE: Record<string, string> = { "work-order": "work-orders", "work-center": "work-centers", item: "inventory", "purchase-order": "purchase-orders", customer: "customers", order: "orders", invoice: "invoices", supplier: "suppliers", quote: "quotes" };
/** The page of a search hit, or of a link in an answer. */
export const pageOf = ({ kind, id }: { kind: string; id: string }) => (kind === "page" ? `/app/${id}` : `/app/${PAGE[kind] ?? kind}/${id}`);
/** The page of a target such as "work-orders/<id>". */
export const targetPage = (target: string) => (target === "products" ? "/app/sales/prices" : `/app/${target}`);
/** Unknown words are shown as they are, so a new state on the server never breaks a page. */
export const named = (table: Record<string, Named>, key: string): Named => table[key] ?? { name: key, tone: "plain" };
export const picks = (table: Record<string, string | { name: string }>) => Object.entries(table).map(([value, v]) => ({ value, label: typeof v === "string" ? v : v.name }));
