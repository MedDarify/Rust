import { type BaseQueryFn, createApi, type FetchArgs, fetchBaseQuery, type FetchBaseQueryError } from "@reduxjs/toolkit/query/react";
import type { Problem } from "@/lib/problem";
import type { Agent, AgentKind, Answer, Bell, BedStatus, Brief, Claim, ClaimPage, ClaimShow, ClaimSummary, Contact, DischargeStep, FreeNurse, Hits, Invite, Labs, LabShow, Level, Lists, LogLine, Me, Overview, Paged, PatientInput, PatientPage, PatientRow, PatientShow, Priority, Reports, Role, Roles, ShiftName, ShiftWeek, Slots, StaffInput, StaffPerson, Suggestion, SuggestionPage, Users, Visit, VisitQuery, VisitStatus, Vital, Waiting, Ward } from "@/lib/types";

const raw = fetchBaseQuery({ baseUrl: "/api", credentials: "same-origin" });

function problemOf(e: FetchBaseQueryError): Problem {
    if (typeof e.status === "number") {
        const data = e.data as { message?: unknown; field?: unknown } | null | undefined;
        if (data && typeof data.message === "string") return { status: e.status, message: data.message, ...(typeof data.field === "string" && { field: data.field }) };
        return { status: e.status, message: e.status >= 500 ? "The server is not answering right now. Try again in a moment." : "That did not work. Try again." };
    }
    return { status: 0, message: "No connection to the server. Check your network and try again." };
}

/** fetchBaseQuery, with errors turned into words a person can read. */
const baseQuery: BaseQueryFn<string | FetchArgs, unknown, Problem> = async (args, call, extra) => {
    const { data, error, meta } = await raw(args, call, extra);
    // The session ended. Asking "who am I" again sends the person to the sign-in page.
    if (error?.status === 401 && !call.endpoint.match(/^(me|login)$/)) call.dispatch(api.util.invalidateTags(["Me"]));
    return error ? { error: problemOf(error), meta } : { data, meta };
};

/** Leaves out empty filters, so the same question always has the same address and cache entry. */
const params = (o: Record<string, string | number | boolean | undefined | null>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== false && v !== 0)) as Record<string, string>;
const post = (url: string, body: unknown = {}) => ({ url, method: "POST", body });
const patch = (url: string, body: unknown) => ({ url, method: "PATCH", body });
const del = (url: string) => ({ url, method: "DELETE" });
type Ok = { ok: true };
type Id = { id: string };

/*
 * One API for the whole app. A query says which data it shows (providesTags) and a mutation
 * says what it changes (invalidatesTags). RTK Query then loads the right lists again.
 */
export const api = createApi({
    reducerPath: "api",
    baseQuery,
    tagTypes: ["Me", "Lists", "Patient", "Visit", "Waitlist", "Bed", "Lab", "Claim", "Staff", "Shift", "Agent", "Suggestion", "Bell", "Overview", "Log", "User"],
    refetchOnReconnect: true,
    keepUnusedDataFor: 120,
    endpoints: (b) => ({
        /* Signing in */
        state: b.query<{ ready: boolean; network: string | null; samples: { name: string; email: string; role: Role }[] }, void>({ query: () => "/auth/state", providesTags: ["Me"] }),
        me: b.query<Me, void>({ query: () => "/auth/me", providesTags: ["Me"] }),
        login: b.mutation<Ok, { email: string; password: string }>({ query: (x) => post("/auth/login", x) }),
        logout: b.mutation<Ok, void>({ query: () => post("/auth/logout") }),
        setup: b.mutation<Ok, { network: string; timezone: string; location: string; name: string; email: string; password: string }>({ query: (x) => post("/auth/setup", x) }),
        rename: b.mutation<unknown, string>({ query: (name) => patch("/auth/me", { name }), invalidatesTags: ["Me", "User"] }),
        password: b.mutation<Ok, { current: string; next: string }>({ query: (x) => post("/auth/password", x) }),
        invite: b.query<Invite, string>({ query: (token) => `/auth/invite/${encodeURIComponent(token)}`, keepUnusedDataFor: 0 }),
        accept: b.mutation<Ok, { token: string; name: string; password: string }>({ query: ({ token, ...x }) => post(`/auth/invite/${encodeURIComponent(token)}`, x) }),

        /* The network */
        lists: b.query<Lists, void>({ query: () => "/lists", providesTags: ["Lists"] }),
        roles: b.query<Roles, void>({ query: () => "/roles", keepUnusedDataFor: 3600 }),
        users: b.query<Users, void>({ query: () => "/users", providesTags: ["User"] }),
        log: b.query<Paged & { lines: LogLine[] }, { q: string; area: string; agents: boolean; page: number }>({ query: (f) => ({ url: "/log", params: params(f) }), providesTags: ["Log"] }),
        updateNetwork: b.mutation<Ok, { name: string; timezone: string }>({ query: (x) => patch("/network", x), invalidatesTags: ["Me", "Log", "Visit", "Overview"] }),
        addLocation: b.mutation<Id, { name: string; kind: string }>({ query: (x) => post("/locations", x), invalidatesTags: ["Lists", "Log"] }),
        addDepartment: b.mutation<Id, { name: string }>({ query: (x) => post("/departments", x), invalidatesTags: ["Lists", "Log"] }),
        addUnit: b.mutation<Id, { name: string; code: string; locationId: string; departmentId: string; beds: string; nurseRatio: string }>({ query: (x) => post("/units", x), invalidatesTags: ["Lists", "Bed", "Shift", "Overview", "Log"] }),
        sendInvite: b.mutation<{ link: string }, { email: string; role: Role }>({ query: (x) => post("/invites", x), invalidatesTags: ["User", "Log"] }),
        cancelInvite: b.mutation<Ok, string>({ query: (id) => del(`/invites/${id}`), invalidatesTags: ["User", "Log"] }),
        updateUser: b.mutation<Ok, { id: string; role?: Role; active?: boolean }>({ query: ({ id, ...x }) => patch(`/users/${id}`, x), invalidatesTags: ["User", "Log"] }),

        /* Patients */
        patients: b.query<Paged & { patients: PatientRow[] }, { q: string; show: PatientShow; page: number }>({ query: (f) => ({ url: "/patients", params: params(f) }), providesTags: ["Patient", "Visit", "Bed"] }),
        patientCounts: b.query<Record<PatientShow, number>, void>({ query: () => "/patients/counts", providesTags: ["Patient", "Visit", "Bed"] }),
        patient: b.query<PatientPage, string>({ query: (id) => `/patients/${id}`, providesTags: ["Patient", "Visit", "Bed", "Lab", "Claim"] }),
        addPatient: b.mutation<Id, PatientInput>({ query: (x) => post("/patients", x), invalidatesTags: ["Patient", "Log"] }),
        updatePatient: b.mutation<Ok, { id: string } & Partial<PatientInput>>({ query: ({ id, ...x }) => patch(`/patients/${id}`, x), invalidatesTags: ["Patient", "Log"] }),
        // Not a query: the answer is personal data and must not stay in the cache.
        reveal: b.mutation<Contact, { id: string; reason: string }>({ query: ({ id, reason }) => post(`/patients/${id}/reveal`, { reason }), invalidatesTags: ["Log"] }),
        addVitals: b.mutation<unknown, { id: string } & Omit<Vital, "id" | "takenAt" | "takenBy">>({ query: ({ id, ...x }) => post(`/patients/${id}/vitals`, x), invalidatesTags: ["Patient", "Log"] }),
        addNote: b.mutation<unknown, { id: string; body: string }>({ query: ({ id, body }) => post(`/patients/${id}/notes`, { body }), invalidatesTags: ["Patient", "Log"] }),
        addMedication: b.mutation<unknown, { id: string; name: string; dose: string; schedule: string }>({ query: ({ id, ...x }) => post(`/patients/${id}/medications`, x), invalidatesTags: ["Patient", "Log"] }),
        stopMedication: b.mutation<unknown, string>({ query: (id) => post(`/medications/${id}/stop`), invalidatesTags: ["Patient", "Log"] }),

        /* Schedule */
        visits: b.query<Visit[], VisitQuery>({ query: (f) => ({ url: "/appointments", params: params(f) }), providesTags: ["Visit"] }),
        slots: b.query<Slots, { doctorId: string; day: string; kind: string }>({ query: (x) => ({ url: "/appointments/slots", params: x }), providesTags: ["Visit", "Staff"], keepUnusedDataFor: 10 }),
        book: b.mutation<Id, { patientId: string; doctorId: string; kind: string; startsAt: string; reason: string }>({ query: (x) => post("/appointments", x), invalidatesTags: ["Visit", "Overview", "Log"] }),
        moveVisit: b.mutation<unknown, { id: string; doctorId: string; startsAt: string }>({ query: ({ id, ...x }) => patch(`/appointments/${id}`, x), invalidatesTags: ["Visit", "Overview", "Log"] }),
        /*
         * The board shows the card in its new column at once. When the server says no,
         * the patch is taken back and the card returns.
         */
        setVisitStatus: b.mutation<unknown, { id: string; status: VisitStatus; board?: VisitQuery }>({
            query: ({ id, status }) => post(`/appointments/${id}/status`, { status }),
            async onQueryStarted({ id, status, board }, { dispatch, queryFulfilled }) {
                if (!board) return;
                const change = dispatch(
                    api.util.updateQueryData("visits", board, (list) => {
                        const v = list.find((x) => x.id === id);
                        if (!v) return;
                        const now = new Date().toISOString();
                        v.status = status;
                        v.next = [];
                        if (status === "CHECKED_IN") v.checkedInAt ??= now;
                        if (status === "IN_VISIT") v.visitAt ??= now;
                        if (status === "DIAGNOSTICS") v.diagnosticsAt = now;
                        if (status === "CHECKOUT") v.checkoutAt = now;
                        if (status === "DONE") v.doneAt = now;
                    }),
                );
                await queryFulfilled.catch(change.undo);
            },
            invalidatesTags: ["Visit", "Overview", "Claim", "Log"],
        }),
        waitlist: b.query<Waiting[], void>({ query: () => "/waitlist", providesTags: ["Waitlist"] }),
        addWaiting: b.mutation<unknown, { patientId: string; departmentId: string; doctorId: string | null; kind: string; priority: Priority }>({ query: (x) => post("/waitlist", x), invalidatesTags: ["Waitlist", "Log"] }),
        removeWaiting: b.mutation<unknown, string>({ query: (id) => del(`/waitlist/${id}`), invalidatesTags: ["Waitlist", "Log"] }),
        bookWaiting: b.mutation<Id, { id: string; doctorId: string; startsAt: string }>({ query: ({ id, ...x }) => post(`/waitlist/${id}/book`, x), invalidatesTags: ["Waitlist", "Visit", "Overview", "Patient", "Log"] }),

        /* Beds */
        beds: b.query<Ward[], void>({ query: () => "/beds", providesTags: ["Bed"] }),
        admit: b.mutation<unknown, { bedId: string; patientId: string; reason: string; days: string }>({ query: ({ bedId, ...x }) => post(`/beds/${bedId}/admit`, x), invalidatesTags: ["Bed", "Overview", "Shift", "Log"] }),
        setBed: b.mutation<unknown, { id: string; status: Exclude<BedStatus, "OCCUPIED"> }>({ query: ({ id, status }) => post(`/beds/${id}/status`, { status }), invalidatesTags: ["Bed", "Overview", "Log"] }),
        cleanFirst: b.mutation<Ok, string>({ query: (id) => post(`/beds/${id}/first`), invalidatesTags: ["Bed", "Log"] }),
        planStay: b.mutation<unknown, { id: string; step?: DischargeStep; days?: string }>({ query: ({ id, ...x }) => patch(`/stays/${id}`, x), invalidatesTags: ["Bed", "Log"] }),
        discharge: b.mutation<unknown, string>({ query: (id) => post(`/stays/${id}/discharge`), invalidatesTags: ["Bed", "Overview", "Shift", "Log"] }),

        /* Labs */
        labs: b.query<Labs, { show: LabShow; q: string; page: number }>({ query: (f) => ({ url: "/labs", params: params(f) }), providesTags: ["Lab"] }),
        orderLab: b.mutation<Id, { patientId: string; doctorId: string; test: string; priority: Priority }>({ query: (x) => post("/labs", x), invalidatesTags: ["Lab", "Log"] }),
        advanceLab: b.mutation<Ok, string>({ query: (id) => post(`/labs/${id}/advance`), invalidatesTags: ["Lab", "Log"] }),
        resultLab: b.mutation<{ flag: string }, { id: string; value: number }>({ query: ({ id, value }) => post(`/labs/${id}/result`, { value }), invalidatesTags: ["Lab", "Bell", "Log"] }),
        signLab: b.mutation<Ok, { id: string; comment: string }>({ query: ({ id, comment }) => post(`/labs/${id}/sign`, { comment }), invalidatesTags: ["Lab", "Bell", "Log"] }),

        /* Billing */
        claims: b.query<Paged & { claims: Claim[] }, { show: ClaimShow; q: string; page: number }>({ query: (f) => ({ url: "/claims", params: params(f) }), providesTags: ["Claim"] }),
        claimSummary: b.query<ClaimSummary, void>({ query: () => "/claims/summary", providesTags: ["Claim"] }),
        claim: b.query<ClaimPage, string>({ query: (id) => `/claims/${id}`, providesTags: ["Claim"] }),
        submitClaims: b.mutation<{ submitted: number }, string[]>({ query: (ids) => post("/claims/submit", { ids }), invalidatesTags: ["Claim", "Overview", "Log"] }),
        denyClaim: b.mutation<unknown, { id: string; reason: string }>({ query: ({ id, reason }) => post(`/claims/${id}/deny`, { reason }), invalidatesTags: ["Claim", "Overview", "Log"] }),
        appealClaim: b.mutation<Ok, { id: string; text: string }>({ query: ({ id, text }) => post(`/claims/${id}/appeal`, { text }), invalidatesTags: ["Claim", "Overview", "Log"] }),
        payClaim: b.mutation<unknown, { id: string; amountCents: number; method: string }>({ query: ({ id, ...x }) => post(`/claims/${id}/pay`, x), invalidatesTags: ["Claim", "Overview", "Log"] }),

        /* Staff */
        staff: b.query<StaffPerson[], void>({ query: () => "/staff", providesTags: ["Staff"] }),
        addStaff: b.mutation<Id, StaffInput>({ query: (x) => post("/staff", x), invalidatesTags: ["Staff", "Lists", "Overview", "Log"] }),
        updateStaff: b.mutation<Ok, { id: string; active?: boolean; workDays?: number[]; startMinute?: number; endMinute?: number; maxHours?: number }>({ query: ({ id, ...x }) => patch(`/staff/${id}`, x), invalidatesTags: ["Staff", "Lists", "Shift", "Overview", "Log"] }),
        shifts: b.query<ShiftWeek, string>({ query: (from) => ({ url: "/shifts", params: { from } }), providesTags: ["Shift"] }),
        freeNurses: b.query<FreeNurse[], { day: string; name: ShiftName; unitId: string }>({ query: (x) => ({ url: "/shifts/free", params: x }), providesTags: ["Shift", "Staff"], keepUnusedDataFor: 0 }),
        addShift: b.mutation<unknown, { staffId: string; unitId: string; day: string; name: ShiftName }>({ query: (x) => post("/shifts", x), invalidatesTags: ["Shift", "Staff", "Log"] }),
        removeShift: b.mutation<unknown, string>({ query: (id) => del(`/shifts/${id}`), invalidatesTags: ["Shift", "Staff", "Log"] }),

        /* Agents */
        agents: b.query<Agent[], void>({ query: () => "/agents", providesTags: ["Agent", "Suggestion"] }),
        runAgents: b.mutation<unknown, void>({ query: () => post("/agents/run"), invalidatesTags: ["Agent", "Suggestion", "Bell", "Overview"] }),
        changeAgent: b.mutation<unknown, { kind: AgentKind; on?: boolean; limit?: number }>({ query: ({ kind, ...x }) => patch(`/agents/${kind}`, x), invalidatesTags: ["Agent", "Suggestion", "Bell", "Overview", "Log"] }),
        suggestions: b.query<Paged & { suggestions: Suggestion[] }, { show: "waiting" | "done"; agent?: AgentKind; page: number }>({ query: (f) => ({ url: "/suggestions", params: params(f) }), providesTags: ["Suggestion"] }),
        suggestion: b.query<SuggestionPage, string>({ query: (id) => `/suggestions/${id}`, providesTags: ["Suggestion"] }),
        // An approval can change almost anything, so everything on the screen loads again. After an error too: the suggestion may have expired.
        approve: b.mutation<unknown, { id: string; text?: string }>({ query: ({ id, text }) => post(`/suggestions/${id}/approve`, text === undefined ? {} : { text }), invalidatesTags: ["Suggestion", "Agent", "Bell", "Overview", "Visit", "Waitlist", "Claim", "Shift", "Staff", "Bed", "Log"] }),
        dismiss: b.mutation<unknown, { id: string; reason: string }>({ query: ({ id, reason }) => post(`/suggestions/${id}/dismiss`, { reason }), invalidatesTags: ["Suggestion", "Agent", "Bell", "Overview", "Log"] }),
        ask: b.mutation<Answer, string>({ query: (question) => post("/ask", { question }) }),

        /* The whole house */
        overview: b.query<Overview, string>({ query: (location) => ({ url: "/overview", params: params({ location }) }), providesTags: ["Overview"] }),
        brief: b.query<Brief, void>({ query: () => "/brief", providesTags: ["Overview", "Suggestion"] }),
        reports: b.query<Reports, number>({ query: (days) => ({ url: "/reports", params: { days: String(days) } }), providesTags: ["Overview"] }),
        search: b.query<Hits, string>({ query: (q) => ({ url: "/search", params: { q } }), keepUnusedDataFor: 30 }),
        bell: b.query<Bell, void>({ query: () => "/bell", providesTags: ["Bell"] }),
        seenBell: b.mutation<unknown, void>({
            query: () => post("/bell"),
            async onQueryStarted(_, { dispatch, queryFulfilled }) {
                const change = dispatch(api.util.updateQueryData("bell", undefined, (d) => void (d.new = 0)));
                await queryFulfilled.catch(change.undo);
            },
        }),
    }),
});
export type Can = Me["can"];
export const allows = (level: Level | undefined, need: Level = "view") => level === "edit" || (need === "view" && level === "view");
