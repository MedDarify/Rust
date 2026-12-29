import { BedDouble, CalendarCheck, FileCheck2, MessageSquareText, ReceiptText, Users, type LucideIcon } from "lucide-react";
import type { AgentKind, Area, BedStatus, ClaimStatus, DischargeStep, LabStatus, Role, StaffKind, SuggestionStatus, VisitStatus } from "@/lib/types";

/** One place for every word that stands for something the server sends. */
export type Tone = "good" | "warn" | "bad" | "info" | "plain" | "dark";

export const ROLES: Record<Role, { name: string; about: string }> = {
  ADMIN: { name: "Admin", about: "Sees and changes everything" },
  OPS: { name: "Operations", about: "Beds, staff, schedule and agents" },
  PHYSICIAN: { name: "Physician", about: "Patients, notes and labs" },
  NURSE: { name: "Nurse", about: "Patients on the ward, vitals and beds" },
  FRONT_DESK: { name: "Front desk", about: "Bookings, check-in and the waitlist" },
  BILLING: { name: "Billing", about: "Claims, appeals and payments" },
  EXECUTIVE: { name: "Executive", about: "Reads the numbers, changes nothing" },
};
export const AREAS: Record<Area, string> = { patients: "Patients", contacts: "Contact details", clinical: "Notes, vitals and labs", schedule: "Schedule", flow: "Patient flow and beds", claims: "Billing", reports: "Reports", staff: "Staff and shifts", agents: "Agents", admin: "Settings" };

export const VISITS: Record<VisitStatus, { name: string; tone: Tone; act: string }> = {
  BOOKED: { name: "Booked", tone: "plain", act: "Book again" },
  CONFIRMED: { name: "Confirmed", tone: "info", act: "Mark as confirmed" },
  CHECKED_IN: { name: "Waiting", tone: "warn", act: "Check in" },
  IN_VISIT: { name: "In visit", tone: "good", act: "Start the visit" },
  DIAGNOSTICS: { name: "Diagnostics", tone: "good", act: "Send to diagnostics" },
  CHECKOUT: { name: "Checkout", tone: "good", act: "Send to checkout" },
  DONE: { name: "Done", tone: "dark", act: "Finish the visit" },
  CANCELLED: { name: "Cancelled", tone: "plain", act: "Cancel the visit" },
  NO_SHOW: { name: "No-show", tone: "bad", act: "Mark as no-show" },
};
export const BEDS: Record<BedStatus, { name: string; dot: string; look: string }> = {
  OCCUPIED: { name: "Occupied", dot: "bg-brand", look: "bg-brand text-white dark:text-[#06281a]" },
  RESERVED: { name: "Reserved", dot: "bg-info", look: "bg-info-soft text-info-ink ring-1 ring-info/40 ring-inset" },
  CLEANING: { name: "Cleaning", dot: "bg-warn", look: "bg-warn-soft text-warn-ink ring-1 ring-warn/50 ring-inset" },
  MAINTENANCE: { name: "Repair", dot: "bg-bad", look: "bg-bad-soft text-bad-ink ring-1 ring-bad/40 ring-inset" },
  AVAILABLE: { name: "Free", dot: "bg-sheet ring-1 ring-quiet ring-inset", look: "bg-sheet text-soft ring-1 ring-quiet ring-inset" },
};
export const STEPS: Record<DischargeStep, { name: string; tone: Tone }> = {
  NOT_PLANNED: { name: "Staying", tone: "plain" },
  FORMS_PENDING: { name: "Forms missing", tone: "warn" },
  RIDE_PENDING: { name: "Waiting for a ride", tone: "warn" },
  READY: { name: "Ready to leave", tone: "good" },
};
export const LABS: Record<LabStatus, { name: string; tone: Tone }> = {
  ORDERED: { name: "Ordered", tone: "plain" },
  COLLECTED: { name: "Sample taken", tone: "info" },
  IN_LAB: { name: "In the lab", tone: "info" },
  RESULTED: { name: "To sign", tone: "warn" },
  SIGNED: { name: "Signed", tone: "good" },
};
export const CLAIMS: Record<ClaimStatus, { name: string; tone: Tone }> = {
  DRAFT: { name: "Draft", tone: "plain" },
  SUBMITTED: { name: "Submitted", tone: "info" },
  DENIED: { name: "Denied", tone: "bad" },
  APPEALED: { name: "Appealed", tone: "warn" },
  PAID: { name: "Paid", tone: "good" },
};
export const SUGGESTIONS: Record<SuggestionStatus, { name: string; tone: Tone }> = {
  WAITING: { name: "Waiting for you", tone: "warn" },
  APPROVED: { name: "Approved", tone: "good" },
  DISMISSED: { name: "Dismissed", tone: "plain" },
  EXPIRED: { name: "Out of date", tone: "plain" },
};
export const AGENTS: Record<AgentKind, { name: string; icon: LucideIcon }> = {
  SCHEDULING: { name: "Scheduling", icon: CalendarCheck },
  REMINDERS: { name: "Reminders", icon: MessageSquareText },
  CLAIMS: { name: "Claims", icon: FileCheck2 },
  BILLING: { name: "Billing", icon: ReceiptText },
  WORKFORCE: { name: "Workforce", icon: Users },
  BEDS: { name: "Beds", icon: BedDouble },
};
export const STAFF: Record<StaffKind, string> = { DOCTOR: "Doctor", NURSE: "Nurse", TECHNICIAN: "Technician", FRONT_DESK: "Front desk" };
export const STATES: Record<string, { name: string; tone: Tone }> = { here: { name: "Here now", tone: "good" }, busy: { name: "In a visit", tone: "warn" }, off: { name: "Off", tone: "plain" } };
export const SEXES = { FEMALE: "Female", MALE: "Male", OTHER: "Other" } as const;
