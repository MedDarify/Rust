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

export type Filter = { q?: string; state?: string; customer?: string; kind?: string; owner?: string; driver?: string; days?: number; page?: number; size?: number };
/** Leaves out empty filters, so the same question always has the same address and cache entry. */
const get = (url: string, o: Filter = {}) => ({ url, params: Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && v !== 0)) as Record<string, string> });
const post = (url: string, body: unknown = {}) => ({ url, method: "POST", body });
const del = (url: string) => ({ url, method: "DELETE" });
const file = (url: string, f: File, more: Record<string, string> = {}) => {
  const body = new FormData();
  body.append("file", f);
  for (const [k, v] of Object.entries(more)) body.append(k, v);
  return { url, method: "POST", body };
};

const LIVE = ["Load", "Road", "Loop", "Customer", "Paper", "Fleet", "Case", "Inbox", "Agent", "Log"] as const;
export type Tag = (typeof LIVE)[number] | "Me" | "People" | "Badge";
export const EVERYTHING: Tag[] = [...LIVE, "Badge"];

/** Which lists are old after an event. The first word of an event says who changed. */
export function tagsOf(event: string): Tag[] {
  const [who] = event.split(".");
  switch (who) {
    case "shipment": return ["Load", "Road", "Badge", "Fleet"];
    case "trucks": return ["Load", "Road", "Fleet"];
    case "road": return ["Road", "Load"];
    case "paper": return ["Paper"];
    case "customer": return ["Customer"];
    case "driver": case "vehicle": case "service": return ["Fleet"];
    case "exception": return ["Case", "Badge"];
    case "message": return ["Inbox", "Badge"];
    case "proposal": case "agents": return ["Agent", "Badge"];
    default: return [];
  }
}

/*
 * One API for the whole app. A query says which data it shows (providesTags) and a mutation
 * says what it changes (invalidatesTags). RTK Query then loads the right lists again.
 */
export const api = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: ["Me", "People", "Badge", ...LIVE],
  refetchOnReconnect: true,
  keepUnusedDataFor: 120,
  endpoints: (b) => ({
    /* Signing in */
    start: b.query<T.StartState, void>({ query: () => "/start" }),
    setup: b.mutation<T.Me, T.SetUp>({ query: (x) => post("/start", x) }),
    me: b.query<T.Me, void>({ query: () => "/session", providesTags: ["Me"] }),
    login: b.mutation<T.Me, { email: string; password: string }>({ query: (x) => post("/session", x) }),
    logout: b.mutation<unknown, void>({ query: () => del("/session") }),
    invite: b.query<T.Invite, string>({ query: (token) => `/invites/${encodeURIComponent(token)}`, keepUnusedDataFor: 0 }),
    join: b.mutation<T.Me, T.Join>({ query: (x) => post("/join", x) }),
    password: b.mutation<unknown, T.NewPassword>({ query: (x) => post("/password", x) }),

    /* This minute */
    badges: b.query<T.Badges, void>({ query: () => "/badges", providesTags: ["Badge"] }),
    pulse: b.query<T.Pulse, void>({ query: () => "/pulse", providesTags: ["Load"] }),
    brief: b.query<T.Brief, void>({ query: () => "/brief", providesTags: ["Load", "Agent"] }),
    network: b.query<T.Network, void>({ query: () => "/network", providesTags: ["Road"] }),
    analytics: b.query<T.Analytics, { days: number; customer?: string }>({ query: (f) => get("/analytics", f), keepUnusedDataFor: 60 }),
    search: b.query<T.Hits, string>({ query: (q) => get("/search", { q }), keepUnusedDataFor: 30 }),
    health: b.query<T.Health, void>({ query: () => "/health", keepUnusedDataFor: 0 }),
    setJam: b.mutation<T.Road, T.NewJam>({ query: (x) => post("/jams", x), invalidatesTags: ["Road", "Load"] }),

    /* Shipments */
    shipments: b.query<T.Shipments, Filter>({ query: (f) => get("/shipments", f), providesTags: ["Load"] }),
    shipment: b.query<T.ShipmentFile, string>({ query: (id) => `/shipments/${id}`, providesTags: ["Load", "Paper"] }),
    book: b.mutation<T.Shipment, T.NewShipment>({ query: (x) => post("/shipments", x), invalidatesTags: ["Load", "Paper"] }),
    quote: b.query<T.Quote, T.NewShipment>({ query: (x) => post("/quote", x), keepUnusedDataFor: 60 }),
    candidates: b.query<T.Candidates, string>({ query: (id) => `/shipments/${id}/candidates`, providesTags: ["Load", "Fleet"] }),
    assign: b.mutation<T.Shipment, { id: string; driverId: string }>({ query: ({ id, driverId }) => post(`/shipments/${id}/driver`, { driverId }), invalidatesTags: ["Load", "Agent"] }),
    detour: b.query<T.Detour, string>({ query: (id) => `/shipments/${id}/detour`, providesTags: ["Load", "Road"] }),
    takeDetour: b.mutation<T.Shipment, string>({ query: (id) => post(`/shipments/${id}/detour`), invalidatesTags: ["Load", "Road", "Agent"] }),
    slots: b.query<T.Slots, string>({ query: (id) => `/shipments/${id}/slots`, providesTags: ["Load"] }),
    rebook: b.mutation<T.Shipment, T.Rebook>({ query: ({ id, ...x }) => post(`/shipments/${id}/window`, x), invalidatesTags: ["Load", "Agent"] }),
    setState: b.mutation<T.Shipment, T.NewState>({ query: ({ id, ...x }) => post(`/shipments/${id}/state`, x), invalidatesTags: ["Load"] }),
    addNote: b.mutation<unknown, { id: string; text: string }>({ query: ({ id, text }) => post(`/shipments/${id}/notes`, { kind: "NOTE", title: "Note", text }), invalidatesTags: ["Load"] }),
    share: b.mutation<T.ShareLink, T.Share>({ query: ({ id, ...x }) => post(`/shipments/${id}/links`, x), invalidatesTags: ["Load"] }),
    stopSharing: b.mutation<unknown, string>({ query: (token) => del(`/links/${token}`), invalidatesTags: ["Load"] }),
    track: b.query<T.Track, string>({ query: (token) => `/track/${encodeURIComponent(token)}` }),
    readOrder: b.mutation<T.ReadResult, File>({ query: (f) => file("/read/order", f) }),

    /* Dispatch and routes */
    board: b.query<T.Board, Filter>({ query: (f) => get("/board", f), providesTags: ["Load", "Fleet"] }),
    loops: b.query<T.Loops, string>({ query: (state) => get("/loops", { state }), providesTags: ["Loop"] }),
    loop: b.query<T.LoopFile, string>({ query: (id) => `/loops/${id}`, providesTags: ["Loop"] }),
    tryOrder: b.mutation<T.LoopFile, { id: string; stops: string[] }>({ query: ({ id, stops }) => post(`/loops/${id}/order`, { stops, save: false }) }),
    saveOrder: b.mutation<T.LoopFile, { id: string; stops: string[] }>({ query: ({ id, stops }) => post(`/loops/${id}/order`, { stops, save: true }), invalidatesTags: ["Loop"] }),

    /* Customers */
    customers: b.query<T.Customers, Filter>({ query: (f) => get("/customers", f), providesTags: ["Customer"] }),
    customer: b.query<T.CustomerFile, string>({ query: (id) => `/customers/${id}`, providesTags: ["Customer", "Load"] }),
    saveCustomer: b.mutation<T.Customer, T.NewCustomer>({ query: (x) => post("/customers", x), invalidatesTags: ["Customer"] }),
    importCustomers: b.mutation<T.ImportPlan, T.Import>({ query: (x) => post("/customers/import", x), invalidatesTags: (r) => (r?.applied ? ["Customer"] : []) }),
    undoImport: b.mutation<T.Done, string>({ query: (id) => del(`/customers/import/${id}`), invalidatesTags: ["Customer"] }),

    /* Papers */
    papers: b.query<T.Papers, Filter>({ query: (f) => get("/papers", f), providesTags: ["Paper"] }),
    askPapers: b.mutation<T.Done, string[]>({ query: (ids) => post("/papers/ask", { ids }), invalidatesTags: ["Paper"] }),
    upload: b.mutation<T.Paper, { file: File; shipment: string; kind: string }>({ query: ({ file: f, ...x }) => file("/papers", f, x), invalidatesTags: ["Paper"] }),

    /* Fleet */
    drivers: b.query<T.Drivers, Filter>({ query: (f) => get("/drivers", f), providesTags: ["Fleet"] }),
    driver: b.query<T.DriverFile, string>({ query: (id) => `/drivers/${id}`, providesTags: ["Fleet"] }),
    saveDriver: b.mutation<T.Driver, T.NewDriver>({ query: (x) => post("/drivers", x), invalidatesTags: ["Fleet"] }),
    readLicence: b.mutation<T.ReadResult, File>({ query: (f) => file("/read/licence", f) }),
    vehicles: b.query<T.Vehicles, Filter>({ query: (f) => get("/vehicles", f), providesTags: ["Fleet"] }),
    vehicle: b.query<T.VehicleFile, string>({ query: (id) => `/vehicles/${id}`, providesTags: ["Fleet"] }),
    vin: b.query<T.VIN, string>({ query: (vin) => `/vin/${encodeURIComponent(vin)}` }),
    addVehicle: b.mutation<T.Vehicle, T.NewVehicle>({ query: (x) => post("/vehicles", x), invalidatesTags: ["Fleet"] }),
    setVehicle: b.mutation<T.Vehicle, { id: string; state: string }>({ query: ({ id, state }) => post(`/vehicles/${id}/state`, { state }), invalidatesTags: ["Fleet"] }),
    planService: b.mutation<T.Service, T.NewService>({ query: ({ id, ...x }) => post(`/vehicles/${id}/services`, x), invalidatesTags: ["Fleet"] }),
    closeService: b.mutation<unknown, string>({ query: (id) => post(`/services/${id}/done`), invalidatesTags: ["Fleet"] }),
    handOver: b.mutation<T.Vehicle, T.GiveVehicle>({ query: ({ id, ...x }) => post(`/vehicles/${id}/driver`, x), invalidatesTags: ["Fleet"] }),

    /* Exceptions */
    cases: b.query<T.Exceptions, Filter>({ query: (f) => get("/exceptions", f), providesTags: ["Case"] }),
    case: b.query<T.ExceptionFile, string>({ query: (id) => `/exceptions/${id}`, providesTags: ["Case"] }),
    openCase: b.mutation<T.Exception, T.NewException>({ query: (x) => post("/exceptions", x), invalidatesTags: ["Case", "Badge"] }),
    changeCase: b.mutation<T.Exception, Partial<T.ExceptionChange> & { id: string }>({ query: ({ id, ...x }) => post(`/exceptions/${id}`, x), invalidatesTags: ["Case"] }),
    closeCase: b.mutation<T.Exception, T.Resolve>({ query: ({ id, ...x }) => post(`/exceptions/${id}/resolve`, x), invalidatesTags: ["Case", "Badge"] }),
    rules: b.query<T.Rules, void>({ query: () => "/rules", providesTags: ["Case"] }),
    saveRule: b.mutation<T.Rule, Omit<T.Rule, "runs" | "lastAt">>({ query: (x) => post("/rules", x), invalidatesTags: ["Case"] }),
    dropRule: b.mutation<unknown, string>({ query: (id) => del(`/rules/${id}`), invalidatesTags: ["Case"] }),

    /* Inbox */
    threads: b.query<T.Threads, Filter>({ query: (f) => get("/threads", f), providesTags: ["Inbox"] }),
    thread: b.query<T.ThreadFile, string>({
      query: (id) => `/threads/${id}`,
      providesTags: ["Inbox"],
      // The server marks an opened conversation as read. The lists on the page learn it here.
      async onQueryStarted(id, { dispatch, getState, queryFulfilled }): Promise<void> {
        try {
          await queryFulfilled;
        } catch {
          return;
        }
        for (const { endpointName, originalArgs } of api.util.selectInvalidatedBy(getState(), ["Inbox"])) {
          if (endpointName !== "threads") continue;
          dispatch(api.util.updateQueryData("threads", originalArgs as Filter, (d) => {
            const t = d.threads.find((x) => x.id === id);
            if (t?.unread) [t.unread, d.unread] = [false, d.unread - 1];
          }));
        }
        dispatch(api.util.invalidateTags(["Badge"]));
      },
    }),
    send: b.mutation<T.Thread, Partial<T.NewMessage> & { text: string }>({ query: (x) => post("/messages", x), invalidatesTags: ["Inbox", "Badge"] }),
    changeThread: b.mutation<T.Thread, T.ThreadChange>({ query: ({ id, state }) => post(`/threads/${id}`, { state }), invalidatesTags: ["Inbox", "Badge"] }),
    draft: b.mutation<T.Draft, Partial<T.AskDraft>>({ query: (x) => post("/drafts", x) }),
    templates: b.query<T.Templates, void>({ query: () => "/templates", providesTags: ["Inbox"] }),
    saveTemplate: b.mutation<T.Template, Omit<T.Template, "uses">>({ query: (x) => post("/templates", x), invalidatesTags: ["Inbox"] }),
    dropTemplate: b.mutation<unknown, string>({ query: (id) => del(`/templates/${id}`), invalidatesTags: ["Inbox"] }),

    /* Agents */
    agents: b.query<T.Overview, void>({ query: () => "/agents", providesTags: ["Agent"] }),
    agent: b.query<T.AgentFile, string>({ query: (key) => `/agents/${key}`, providesTags: ["Agent"] }),
    proposals: b.query<T.Proposals, Filter>({ query: (f) => get("/proposals", f), providesTags: ["Agent"] }),
    decide: b.mutation<T.Proposal, { id: string; yes: boolean; reason?: string; text?: string }>({ query: ({ id, ...x }) => post(`/proposals/${id}`, x), invalidatesTags: ["Agent", "Badge", "Load", "Road", "Case", "Inbox", "Fleet"] }),
    setLevel: b.mutation<T.Capability, T.SetLevel>({ query: ({ key, ...x }) => post(`/skills/${key}`, x), invalidatesTags: ["Agent"] }),
    tryLevel: b.query<T.TrialResult, T.Trial>({ query: ({ key, ...x }) => post(`/skills/${key}/try`, x), providesTags: ["Agent"] }),
    switchAgent: b.mutation<T.Overview, T.Switch>({ query: ({ key, on }) => post(`/agents/${key}/switch`, { on }), invalidatesTags: ["Agent", "Badge"] }),
    pauseAgents: b.mutation<T.Overview, boolean>({ query: (on) => post("/agents/pause", { on }), invalidatesTags: ["Agent"] }),
    saveRail: b.mutation<T.Guardrail, { key: string; on: boolean; value: number }>({ query: ({ key, ...x }) => post(`/rails/${key}`, x), invalidatesTags: ["Agent"] }),

    /* People */
    people: b.query<T.People, void>({ query: () => "/people", providesTags: ["People"] }),
    changePerson: b.mutation<unknown, T.PersonChange>({ query: ({ id, ...x }) => post(`/people/${id}`, x), invalidatesTags: ["People"] }),
    sendInvite: b.mutation<T.Invite, T.NewInvite>({ query: (x) => post("/invites", x), invalidatesTags: ["People"] }),
    dropInvite: b.mutation<unknown, string>({ query: (id) => del(`/invites/${id}`), invalidatesTags: ["People"] }),
    saveCompany: b.mutation<T.Company, T.Company>({ query: (x) => post("/company", x), invalidatesTags: ["Me"] }),
    log: b.query<T.Log, Filter>({ query: (f) => get("/log", f), providesTags: ["Log"] }),
  }),
});
