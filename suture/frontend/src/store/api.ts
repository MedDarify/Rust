import { type BaseQueryFn, createApi, type FetchArgs, fetchBaseQuery, type FetchBaseQueryError } from "@reduxjs/toolkit/query/react";
import type { Problem } from "@/lib/problem";
import type * as T from "@/lib/types";

const raw = fetchBaseQuery({ baseUrl: "/api", credentials: "same-origin" });

function problemOf(e: FetchBaseQueryError): Problem {
  if (typeof e.status === "number") {
    const data = e.data as { message?: unknown; field?: unknown } | null | undefined;
    if (data && typeof data.message === "string") return { status: e.status, message: data.message, ...(typeof data.field === "string" && data.field && { field: data.field }) };
    return { status: e.status, message: e.status >= 500 ? "The server is not answering right now. Try again in a moment." : "That did not work. Try again." };
  }
  return { status: 0, message: "No connection to the server. Check your network and try again." };
}

/** fetchBaseQuery, with errors turned into words a person can read. */
const baseQuery: BaseQueryFn<string | FetchArgs, unknown, Problem> = async (args, call, extra) => {
  const { data, error, meta } = await raw(args, call, extra);
  // The session ended. Asking "who am I" again sends the person to the sign-in page.
  if (error?.status === 401 && !/^(me|login)$/.test(call.endpoint)) call.dispatch(api.util.invalidateTags(["Me"]));
  return error ? { error: problemOf(error), meta } : { data, meta };
};

type Params = Record<string, string | number | undefined>;
/** Leaves out empty filters, so the same question always has the same address and cache entry. */
const get = (url: string, o: Params = {}) => ({ url, params: Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && v !== 0)) as Record<string, string> });
const post = (url: string, body: unknown = {}) => ({ url, method: "POST", body });
const put = (url: string, body: unknown) => ({ url, method: "PUT", body });
const del = (url: string) => ({ url, method: "DELETE" });
type Tag = "Me" | "People" | "Patient" | "Clinical" | "Visit" | "Money" | "Staff" | "Clinic" | "Finding" | "Report" | "Log";
/** What can change while somebody else works. */
const LIVE: Tag[] = ["Patient", "Clinical", "Visit", "Money", "Staff", "Clinic", "Finding", "Report", "Log"];
type WithId<X> = X & { id: string };

/*
 * One API for the whole app. A query says which data it shows (providesTags) and a mutation
 * says what it changes (invalidatesTags). RTK Query then loads the right lists again.
 */
export const api = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: ["Me", "People", ...LIVE],
  refetchOnReconnect: true,
  keepUnusedDataFor: 120,
  endpoints: (b) => ({
    /* Signing in */
    state: b.query<T.State, void>({ query: () => "/auth/state", providesTags: ["Me"] }),
    me: b.query<T.Me, void>({ query: () => "/auth/me", providesTags: ["Me"] }),
    login: b.mutation<unknown, { email: string; password: string }>({ query: (x) => post("/auth/login", x) }),
    logout: b.mutation<unknown, void>({ query: () => post("/auth/logout") }),
    setup: b.mutation<unknown, Partial<T.SetUpRequest>>({ query: (x) => post("/auth/setup", x) }),
    password: b.mutation<unknown, { old: string; password: string }>({ query: (x) => post("/auth/password", x) }),
    invite: b.query<T.InviteView, string>({ query: (token) => `/auth/invite/${encodeURIComponent(token)}`, keepUnusedDataFor: 0 }),
    accept: b.mutation<unknown, { token: string; name: string; password: string }>({ query: ({ token, ...x }) => post(`/auth/invite/${encodeURIComponent(token)}`, x) }),

    /* The whole group */
    home: b.query<T.Home, { month: string; clinic: string }>({ query: (f) => get("/home", f), providesTags: ["Patient", "Clinical", "Visit", "Money", "Finding"] }),
    locations: b.query<T.Locations, string>({ query: (month) => get("/locations", { month }), providesTags: ["Visit", "Money", "Clinic"] }),
    search: b.query<T.Hits, string>({ query: (q) => get("/search", { q }), keepUnusedDataFor: 30 }),
    /** A line that stays open. It only says that something changed; the lists on the screen are then loaded again. */
    live: b.query<{ up: boolean }, void>({
      queryFn: () => ({ data: { up: false } }),
      keepUnusedDataFor: 5,
      async onCacheEntryAdded(_, { dispatch, updateCachedData, cacheDataLoaded, cacheEntryRemoved }) {
        await cacheDataLoaded.catch(() => undefined);
        const line = new EventSource("/api/live");
        let timer: ReturnType<typeof setTimeout> | undefined;
        line.onopen = () => updateCachedData((d) => void (d.up = true));
        line.onerror = () => updateCachedData((d) => void (d.up = false));
        line.onmessage = (m) => {
          if (m.data !== "changed") return;
          timer ??= setTimeout(() => {
            timer = undefined;
            dispatch(api.util.invalidateTags(LIVE));
          }, 400);
        };
        await cacheEntryRemoved;
        clearTimeout(timer);
        line.close();
      },
    }),

    /* Patients */
    patients: b.query<T.Patients, { q: string; state: string; clinic: string; payer: string; page: number }>({ query: (f) => get("/patients", f), providesTags: ["Patient"] }),
    patient: b.query<T.PatientFile, string>({ query: (id) => `/patients/${id}`, providesTags: ["Patient", "Clinical"] }),
    savePatient: b.mutation<T.Patient, Partial<T.Patient>>({ query: ({ id, ...x }) => (id ? put(`/patients/${id}`, x) : post("/patients", x)), invalidatesTags: ["Patient"] }),
    patientVisits: b.query<T.Calendar, string>({ query: (id) => `/patients/${id}/appointments`, providesTags: ["Visit"] }),
    patientMoney: b.query<T.PatientMoney, string>({ query: (id) => `/patients/${id}/money`, providesTags: ["Money"] }),
    writeMessage: b.mutation<unknown, { id: string; body: string }>({ query: ({ id, body }) => post(`/patients/${id}/messages`, { body }), invalidatesTags: ["Patient", "Clinical"] }),
    addAllergy: b.mutation<unknown, { id: string; name: string; reaction: string; year: string }>({ query: ({ id, ...x }) => post(`/patients/${id}/allergies`, x), invalidatesTags: ["Patient"] }),
    addMedicine: b.mutation<unknown, { id: string; name: string; dose: string; how: string; runsOut: string; refills: number; sure: boolean }>({ query: ({ id, ...x }) => post(`/patients/${id}/medicines`, x), invalidatesTags: ["Patient", "Clinical"] }),

    /* Clinical */
    work: b.query<T.ClinicalWork, { staff: string; clinic: string }>({ query: (f) => get("/clinical", f), providesTags: ["Clinical"] }),
    visit: b.query<T.VisitFile, string>({ query: (id) => `/clinical/visits/${id}`, providesTags: ["Clinical"] }),
    startVisit: b.mutation<T.Visit, string>({ query: (id) => post(`/clinical/visits/${id}/start`), invalidatesTags: ["Clinical"] }),
    saveNote: b.mutation<T.VisitFile, WithId<Pick<T.Visit, "story" | "findings" | "assessment" | "plan" | "serviceCode" | "version">>>({
      query: ({ id, ...x }) => put(`/clinical/visits/${id}`, x),
      // The answer is the whole page, so nothing has to be loaded again while someone types.
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        const done = await queryFulfilled.catch(() => undefined);
        if (done) dispatch(api.util.upsertQueryData("visit", id, done.data));
      },
    }),
    settleMedicine: b.mutation<T.VisitFile, WithId<{ medicineId: string; noteIsRight: boolean }>>({ query: ({ id, ...x }) => post(`/clinical/visits/${id}/settle`, x), invalidatesTags: ["Clinical", "Patient"] }),
    signVisit: b.mutation<T.Visit, string>({ query: (id) => post(`/clinical/visits/${id}/sign`), invalidatesTags: ["Clinical", "Money", "Visit"] }),
    seeResult: b.mutation<unknown, string>({ query: (id) => post(`/clinical/results/${id}/seen`), invalidatesTags: ["Clinical", "Patient"] }),
    renewMedicine: b.mutation<unknown, { id: string; days: number }>({ query: ({ id, days }) => post(`/clinical/medicines/${id}/renew`, { days }), invalidatesTags: ["Clinical", "Patient"] }),
    stopMedicine: b.mutation<unknown, string>({ query: (id) => post(`/clinical/medicines/${id}/stop`), invalidatesTags: ["Clinical", "Patient"] }),

    /* Appointments */
    calendar: b.query<T.Calendar, { from: string; to: string; clinic: string; staff: string }>({ query: (f) => get("/appointments", f), providesTags: ["Visit"] }),
    month: b.query<T.Month, { from: string; clinic: string }>({ query: (f) => get("/appointments/month", f), providesTags: ["Visit"] }),
    slots: b.query<T.Slots, { day: string; minutes: number; clinic: string; staff: string; without?: string }>({ query: (f) => get("/appointments/slots", f), providesTags: ["Visit"], keepUnusedDataFor: 5 }),
    book: b.mutation<T.Appointment, Partial<T.BookRequest>>({ query: (x) => post("/appointments", x), invalidatesTags: ["Visit"] }),
    move: b.mutation<T.Appointment, T.MoveRequest>({ query: ({ id, ...x }) => post(`/appointments/${id}/move`, x), invalidatesTags: ["Visit"] }),
    setStatus: b.mutation<T.Appointment, { id: string; status: string; reason?: string }>({ query: ({ id, ...x }) => post(`/appointments/${id}/status`, x), invalidatesTags: ["Visit", "Clinical", "Clinic"] }),
    waiting: b.query<T.Waiting, string>({ query: (clinic) => get("/appointments/waiting", { clinic }), providesTags: ["Visit"] }),
    addWaiting: b.mutation<T.WaitingRow, Partial<T.WaitingRow>>({ query: (x) => post("/appointments/waiting", x), invalidatesTags: ["Visit"] }),
    dropWaiting: b.mutation<unknown, string>({ query: (id) => del(`/appointments/waiting/${id}`), invalidatesTags: ["Visit"] }),
    load: b.query<T.Load, string>({ query: (clinic) => get("/appointments/load", { clinic }), providesTags: ["Visit"] }),
    fill: b.mutation<T.FillPlan, { clinicId: string; day: string; apply: boolean; waitingIds?: string[] }>({ query: (x) => post("/appointments/fill", x), invalidatesTags: (_, e, x) => (x.apply && !e ? ["Visit", "Finding"] : []) }),

    /* Billing */
    moneyMonth: b.query<T.MoneyMonth, { month: string; clinic: string }>({ query: (f) => get("/billing/month", f), providesTags: ["Money"] }),
    revenue: b.query<T.Revenue, { month: string; clinic: string }>({ query: (f) => get("/billing/revenue", f), providesTags: ["Money"] }),
    claims: b.query<T.Claims, { q: string; status: string; clinic: string; payer: string; denial: string; page: number }>({ query: (f) => get("/billing/claims", f), providesTags: ["Money"] }),
    claim: b.query<T.ClaimFile, string>({ query: (id) => `/billing/claims/${id}`, providesTags: ["Money"] }),
    sendClaims: b.mutation<T.Moved, string[]>({ query: (ids) => post("/billing/claims/send", { ids }), invalidatesTags: ["Money"] }),
    fixClaim: b.mutation<T.Claim, T.ClaimFix>({ query: ({ id, ...x }) => post(`/billing/claims/${id}/fix`, x), invalidatesTags: ["Money"] }),
    writeOff: b.mutation<T.Claim, { id: string; text: string }>({ query: ({ id, text }) => post(`/billing/claims/${id}/write-off`, { text }), invalidatesTags: ["Money"] }),
    appeals: b.query<T.Appeals, { clinic: string; payer: string }>({ query: (f) => get("/billing/appeals", f), providesTags: ["Money"] }),
    approveAppeals: b.mutation<T.Batch, string[]>({ query: (ids) => post("/billing/appeals", { ids }), invalidatesTags: ["Money", "Finding"] }),
    batches: b.query<T.Batches, void>({ query: () => "/billing/batches", providesTags: ["Money"] }),
    undoBatch: b.mutation<T.Batch, string>({ query: (id) => post(`/billing/batches/${id}/undo`), invalidatesTags: ["Money", "Finding"] }),
    deposits: b.query<T.Deposits, { payer: string; status: string }>({ query: (f) => get("/billing/deposits", f), providesTags: ["Money"] }),
    deposit: b.query<T.DepositFile, string>({ query: (id) => `/billing/deposits/${id}`, providesTags: ["Money"] }),
    settleDeposit: b.mutation<T.Deposit, { id: string; text: string }>({ query: ({ id, text }) => post(`/billing/deposits/${id}/settle`, { text }), invalidatesTags: ["Money", "Finding"] }),
    invoices: b.query<T.Invoices, { q: string; status: string; clinic: string; page: number }>({ query: (f) => get("/billing/invoices", f), providesTags: ["Money"] }),
    pay: b.mutation<T.Invoice, { id: string; cents: number; method: string; note: string; back: boolean }>({ query: ({ id, back, ...x }) => post(`/billing/invoices/${id}/${back ? "refund" : "pay"}`, x), invalidatesTags: ["Money"] }),

    /* Workforce */
    staff: b.query<T.StaffList, { q: string; role: string; clinic: string }>({ query: (f) => get("/workforce/staff", f), providesTags: ["Staff"] }),
    member: b.query<T.StaffFile, string>({ query: (id) => `/workforce/staff/${id}`, providesTags: ["Staff"] }),
    saveMember: b.mutation<T.StaffMember, Partial<T.StaffMember>>({ query: (x) => post("/workforce/staff", x), invalidatesTags: ["Staff"] }),
    week: b.query<T.Week, { from: string; clinic: string }>({ query: (f) => get("/workforce/week", f), providesTags: ["Staff"] }),
    saveShift: b.mutation<T.Shift, Partial<T.Shift>>({ query: (x) => post("/workforce/shifts", x), invalidatesTags: ["Staff", "Visit"] }),
    dropShift: b.mutation<unknown, string>({ query: (id) => del(`/workforce/shifts/${id}`), invalidatesTags: ["Staff", "Visit"] }),
    publishWeek: b.mutation<T.Published, { from: string; clinicId: string }>({ query: (x) => post("/workforce/publish", x), invalidatesTags: ["Staff"] }),
    timeOff: b.query<T.TimeOffList, string>({ query: (clinic) => get("/workforce/time-off", { clinic }), providesTags: ["Staff"] }),
    askTimeOff: b.mutation<T.TimeOff, Partial<T.TimeOff>>({ query: (x) => post("/workforce/time-off", x), invalidatesTags: ["Staff"] }),
    decideTimeOff: b.mutation<unknown, { id: string; yes: boolean }>({ query: ({ id, yes }) => post(`/workforce/time-off/${id}/decide`, { yes }), invalidatesTags: ["Staff", "Visit"] }),

    /* Clinics */
    clinics: b.query<T.Clinics, void>({ query: () => "/clinics", providesTags: ["Clinic"], keepUnusedDataFor: 3600 }),
    clinic: b.query<T.ClinicFile, string>({ query: (id) => `/clinics/${id}`, providesTags: ["Clinic", "Visit"] }),
    saveClinic: b.mutation<T.Clinic, Partial<T.Clinic>>({ query: (x) => post("/clinics", x), invalidatesTags: ["Clinic"] }),
    closeDay: b.mutation<unknown, { id: string; day: string; reason: string }>({ query: ({ id, ...x }) => post(`/clinics/${id}/closed`, x), invalidatesTags: ["Clinic", "Visit"] }),
    openDay: b.mutation<unknown, string>({ query: (id) => del(`/clinics/closed/${id}`), invalidatesTags: ["Clinic", "Visit"] }),

    /* Intelligence and reports */
    findings: b.query<T.Findings, void>({ query: () => "/intelligence/findings", providesTags: ["Finding"] }),
    finding: b.query<T.Finding, string>({ query: (id) => `/intelligence/findings/${id}`, providesTags: ["Finding"] }),
    decide: b.mutation<T.Finding, { id: string; yes: boolean; note: string }>({ query: ({ id, ...x }) => post(`/intelligence/findings/${id}/decide`, x), invalidatesTags: ["Finding", "Money", "Visit"] }),
    look: b.mutation<T.Findings, void>({ query: () => post("/intelligence/look"), invalidatesTags: ["Finding"] }),
    rules: b.query<T.Rules, void>({ query: () => "/intelligence/rules", providesTags: ["Finding"] }),
    saveRule: b.mutation<T.Rule, { kind: string; active: boolean; limit: number }>({ query: ({ kind, ...x }) => put(`/intelligence/rules/${kind}`, x), invalidatesTags: ["Finding"] }),
    ask: b.mutation<T.Answer, { text: string; after: string }>({ query: (x) => post("/intelligence/ask", x), invalidatesTags: ["Finding"] }),
    questions: b.query<T.Questions, void>({ query: () => "/intelligence/questions", providesTags: ["Finding"] }),
    answer: b.query<T.Answer, string>({ query: (id) => `/intelligence/questions/${id}`, keepUnusedDataFor: 3600 }),
    reports: b.query<T.Reports, void>({ query: () => "/reports", providesTags: ["Report"] }),
    report: b.query<T.Report, string>({ query: (id) => `/reports/${id}`, providesTags: ["Report"] }),
    writeReport: b.mutation<T.Report, T.ReportRequest>({ query: (x) => post("/reports", x), invalidatesTags: ["Report"] }),
    approveReport: b.mutation<T.Report, string>({ query: (id) => post(`/reports/${id}/approve`), invalidatesTags: ["Report"] }),
    dropReport: b.mutation<unknown, string>({ query: (id) => del(`/reports/${id}`), invalidatesTags: (_, e) => (e ? [] : ["Report"]) }),
    flow: b.query<T.Flow, { from: string; to: string; clinic: string }>({ query: (f) => get("/reports/flow", f), providesTags: ["Visit"] }),
    pulse: b.query<T.Pulse, { from: string; to: string; clinic: string }>({ query: (f) => get("/reports/pulse", f), providesTags: ["Visit"] }),

    /* Settings */
    people: b.query<T.People, void>({ query: () => "/admin/people", providesTags: ["People"] }),
    sendInvite: b.mutation<T.InviteLink, { email: string; role: string }>({ query: (x) => post("/admin/invites", x), invalidatesTags: ["People"] }),
    dropInvite: b.mutation<unknown, string>({ query: (id) => del(`/admin/invites/${id}`), invalidatesTags: ["People"] }),
    changePerson: b.mutation<unknown, { id: string; role: string; active: boolean }>({ query: ({ id, ...x }) => put(`/admin/people/${id}`, x), invalidatesTags: ["People"] }),
    savePractice: b.mutation<T.Organization, T.Organization>({ query: (x) => put("/admin/practice", x), invalidatesTags: ["Me"] }),
    activity: b.query<T.Activity, { q: string; service: string; page: number }>({ query: (f) => get("/admin/activity", f), providesTags: ["Log"] }),
    services: b.query<T.Services, void>({ query: () => "/services", keepUnusedDataFor: 0 }),
  }),
});
export const allows = (level: T.Level | undefined, need: T.Level = "view") => level === "edit" || (need === "view" && level === "view");
