import { type BaseQueryFn, createApi, type FetchArgs, fetchBaseQuery, type FetchBaseQueryError } from "@reduxjs/toolkit/query/react";
import type { Problem } from "@/lib/problem";
import type * as T from "@/lib/types";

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
  if (error?.status === 401 && !/^(me|login)$/.test(call.endpoint)) call.dispatch(api.util.invalidateTags(["Me"]));
  return error ? { error: problemOf(error), meta } : { data, meta };
};

/** Leaves out empty filters, so the same question always has the same address and cache entry. */
const params = (o: Record<string, string | number | undefined>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && v !== 0)) as Record<string, string>;
const post = (url: string, body: unknown = {}) => ({ url, method: "POST", body });
const put = (url: string, body: unknown) => ({ url, method: "PUT", body });
const patch = (url: string, body: unknown) => ({ url, method: "PATCH", body });
const del = (url: string) => ({ url, method: "DELETE" });
type Ok = { ok: true };
type Tag = "Me" | "Session" | "People" | "Work" | "Floor" | "Quality" | "Ticket" | "Stock" | "Purchase" | "Sale" | "Price" | "Money" | "Agent" | "Home" | "Log";

/** What an approval, a delivery or a finished order may change. */
const ALL: Tag[] = ["Work", "Floor", "Quality", "Ticket", "Stock", "Purchase", "Sale", "Price", "Money", "Agent", "Home", "Log"];
/** Which lists are old after something happened on the floor. */
const AFTER: Record<string, Tag[]> = { PART: ["Work", "Home"], STATE: ["Floor", "Work", "Home"], ORDER: ["Work", "Sale", "Stock", "Quality", "Home", "Log"], QUALITY: ["Quality", "Work", "Home", "Log"], TICKET: ["Ticket", "Floor", "Home", "Log"] };

/*
 * One API for the whole app. A query says which data it shows (providesTags) and a mutation
 * says what it changes (invalidatesTags). RTK Query then loads the right lists again.
 */
export const api = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: ["Me", "Session", "People", ...ALL],
  refetchOnReconnect: true,
  keepUnusedDataFor: 120,
  endpoints: (b) => ({
    /* Signing in */
    state: b.query<T.State, void>({ query: () => "/auth/state", providesTags: ["Me"] }),
    me: b.query<T.Me, void>({ query: () => "/auth/me", providesTags: ["Me"] }),
    login: b.mutation<Ok, { email: string; password: string }>({ query: (x) => post("/auth/login", x) }),
    logout: b.mutation<Ok, void>({ query: () => post("/auth/logout") }),
    setup: b.mutation<Ok, { company: string; city: string; name: string; email: string; password: string }>({ query: (x) => post("/auth/setup", x) }),
    saveMe: b.mutation<T.User, { name: string; title: string }>({ query: (x) => patch("/auth/me", x), invalidatesTags: ["Me", "People"] }),
    password: b.mutation<unknown, { current: string; next: string }>({ query: (x) => post("/auth/password", x), invalidatesTags: ["Session"] }),
    sessions: b.query<T.SessionList, void>({ query: () => "/auth/sessions", providesTags: ["Session"] }),
    endSession: b.mutation<unknown, string>({ query: (id) => del(`/auth/sessions/${id}`), invalidatesTags: ["Session"] }),
    invite: b.query<T.Invite, string>({ query: (token) => `/auth/invite/${encodeURIComponent(token)}`, keepUnusedDataFor: 0 }),
    accept: b.mutation<Ok, { token: string; name: string; password: string }>({ query: ({ token, ...x }) => post(`/auth/invite/${encodeURIComponent(token)}`, x) }),

    /* The whole factory */
    home: b.query<T.Home, void>({ query: () => "/home", providesTags: ["Home", "Agent"] }),
    analytics: b.query<T.Analytics, number>({ query: (days) => `/analytics?days=${days}`, keepUnusedDataFor: 300 }),
    search: b.query<T.Hits, string>({ query: (q) => ({ url: "/search", params: { q } }), keepUnusedDataFor: 30 }),
    /*
     * The live line from the machines. It stays open while a page uses it. A machine's new state
     * goes straight into the lists that show it; what else changed is loaded again, at most every
     * three seconds, because a running shop reports parts all the time.
     */
    live: b.query<T.Live, void>({
      queryFn: () => ({ data: { up: false, events: [] } }),
      keepUnusedDataFor: 5,
      async onCacheEntryAdded(_, { dispatch, updateCachedData, cacheDataLoaded, cacheEntryRemoved }) {
        await cacheDataLoaded.catch(() => undefined);
        const line = new EventSource("/api/live");
        const old = new Set<Tag>();
        let timer: ReturnType<typeof setTimeout> | undefined;
        const up = (yes: boolean) => updateCachedData((d) => void (d.up = yes));
        line.addEventListener("beat", () => up(true));
        line.onerror = () => up(false);
        line.addEventListener("floor", (message: MessageEvent<string>) => {
          const event = JSON.parse(message.data) as T.FloorEvent;
          updateCachedData((d) => {
            d.up = true;
            d.events = [event, ...d.events].slice(0, 40);
          });
          const { center } = event;
          if (center) {
            const swap = (list: T.WorkCenter[] | undefined) => {
              const i = list?.findIndex((c) => c.id === center.id) ?? -1;
              if (list && i >= 0) list[i] = center;
            };
            dispatch(api.util.updateQueryData("floor", undefined, (d) => swap(d.centers)));
            dispatch(api.util.updateQueryData("home", undefined, (d) => swap(d.floor?.centers)));
          }
          for (const tag of AFTER[event.kind] ?? []) old.add(tag);
          timer ??= setTimeout(() => {
            timer = undefined;
            dispatch(api.util.invalidateTags([...old]));
            old.clear();
          }, 3000);
        });
        await cacheEntryRemoved;
        clearTimeout(timer);
        line.close();
      },
    }),

    /* Production */
    floor: b.query<T.Floor, void>({ query: () => "/floor", providesTags: ["Floor"] }),
    center: b.query<T.WorkCenterDetail, string>({ query: (id) => `/work-centers/${id}`, providesTags: ["Floor", "Ticket"] }),
    setState: b.mutation<T.WorkCenter, { id: string; state: "DOWN" | "IDLE"; reason: string }>({ query: ({ id, ...x }) => post(`/work-centers/${id}/state`, x), invalidatesTags: ["Floor", "Home", "Work", "Log"] }),
    workOrders: b.query<T.WorkOrderPage, { q: string; status: string; page: number }>({ query: (f) => ({ url: "/work-orders", params: params(f) }), providesTags: ["Work"] }),
    workOrder: b.query<T.WorkOrderDetail, string>({ query: (id) => `/work-orders/${id}`, providesTags: ["Work", "Quality"] }),
    addWorkOrder: b.mutation<T.WorkOrder, { sku: string; qty: number; due: string; priority: string; customer: string }>({ query: (x) => post("/work-orders", x), invalidatesTags: ["Work", "Home", "Log"] }),
    moveWorkOrder: b.mutation<T.WorkOrder, { id: string; action: "RELEASE" | "HOLD" | "RESUME" | "CANCEL"; reason: string }>({ query: ({ id, ...x }) => post(`/work-orders/${id}/move`, x), invalidatesTags: ["Work", "Floor", "Stock", "Sale", "Home", "Log"] }),
    startStep: b.mutation<T.Operation, string>({ query: (id) => post(`/operations/${id}/start`), invalidatesTags: ["Work", "Floor", "Stock", "Sale", "Home", "Log"] }),
    reportStep: b.mutation<T.Operation, { id: string; good: number; scrap: number; finish: boolean }>({ query: ({ id, ...x }) => post(`/operations/${id}/report`, x), invalidatesTags: ["Work", "Floor", "Quality", "Stock", "Sale", "Home", "Log"] }),
    routings: b.query<T.RoutingList, void>({ query: () => "/routings", keepUnusedDataFor: 3600 }),
    schedule: b.query<T.Schedule, { from: string; days: number }>({ query: (x) => ({ url: "/schedule", params: params(x) }), providesTags: ["Work", "Floor"] }),
    /** The bar moves at once. When the server says no, the change is taken back. */
    moveStep: b.mutation<T.Operation, { id: string; centerId: string; start: string; view: { from: string; days: number } }>({
      query: ({ id, centerId, start }) => post(`/operations/${id}/move`, { centerId, start }),
      async onQueryStarted({ id, centerId, start, view }, { dispatch, queryFulfilled }) {
        const change = dispatch(
          api.util.updateQueryData("schedule", view, (s) => {
            const op = s.operations.find((o) => o.id === id);
            if (!op) return;
            const length = Date.parse(op.plannedEnd) - Date.parse(op.plannedStart);
            op.centerId = centerId;
            op.plannedStart = start;
            op.plannedEnd = new Date(Date.parse(start) + length).toISOString();
          }),
        );
        await queryFulfilled.catch(change.undo);
      },
      invalidatesTags: ["Work", "Floor", "Agent", "Log"],
    }),

    /* Quality and maintenance */
    inspections: b.query<T.InspectionList, string>({ query: (status) => ({ url: "/inspections", params: params({ status }) }), providesTags: ["Quality"] }),
    recordInspection: b.mutation<T.Inspection, { id: string; values: number[] }>({ query: ({ id, values }) => post(`/inspections/${id}/record`, { values }), invalidatesTags: ["Quality", "Work", "Stock", "Sale", "Home", "Log"] }),
    ncrs: b.query<T.NcrList, string>({ query: (status) => ({ url: "/ncrs", params: params({ status }) }), providesTags: ["Quality"] }),
    openNcr: b.mutation<T.Ncr, { workOrderId: string; title: string; detail: string; qty: number; severity: string }>({ query: (x) => post("/ncrs", x), invalidatesTags: ["Quality", "Work", "Agent", "Home", "Log"] }),
    closeNcr: b.mutation<T.Ncr, { id: string; disposition: string }>({ query: ({ id, disposition }) => post(`/ncrs/${id}/close`, { disposition }), invalidatesTags: ["Quality", "Work", "Home", "Log"] }),
    tickets: b.query<T.TicketList, string>({ query: (status) => ({ url: "/tickets", params: params({ status }) }), providesTags: ["Ticket"] }),
    openTicket: b.mutation<T.Ticket, { centerId: string; title: string; detail: string; severity: string }>({ query: (x) => post("/tickets", x), invalidatesTags: ["Ticket", "Agent", "Home", "Log"] }),
    moveTicket: b.mutation<T.Ticket, { id: string; action: "START" | "DONE" }>({ query: ({ id, action }) => post(`/tickets/${id}/move`, { action }), invalidatesTags: ["Ticket", "Floor", "Home", "Log"] }),

    /* Inventory and purchasing */
    items: b.query<T.ItemPage, { q: string; kind: string; level: string; page: number }>({ query: (f) => ({ url: "/items", params: params(f) }), providesTags: ["Stock"] }),
    item: b.query<T.ItemDetail, string>({ query: (id) => `/items/${id}`, providesTags: ["Stock", "Purchase"] }),
    saveItem: b.mutation<T.Item, { id: string; sku: string; name: string; kind: string; unit: string; cost: number; reorderAt: number; reorderQty: number; bin: string; supplierId?: string }>({ query: ({ id, ...x }) => (id ? put(`/items/${id}`, x) : post("/items", x)), invalidatesTags: ["Stock", "Home", "Log"] }),
    countItem: b.mutation<T.Item, { id: string; counted: number; reason: string }>({ query: ({ id, ...x }) => post(`/items/${id}/count`, x), invalidatesTags: ["Stock", "Home", "Log"] }),
    lots: b.query<T.LotList, { q: string; status: string }>({ query: (f) => ({ url: "/lots", params: params(f) }), providesTags: ["Stock"] }),
    setLot: b.mutation<T.Lot, { id: string; status: "OK" | "HOLD"; reason: string }>({ query: ({ id, ...x }) => post(`/lots/${id}/status`, x), invalidatesTags: ["Stock", "Log"] }),
    movements: b.query<T.MovementPage, { q: string; kind: string; page: number }>({ query: (f) => ({ url: "/movements", params: params(f) }), providesTags: ["Stock"] }),
    suppliers: b.query<T.SupplierList, void>({ query: () => "/suppliers", providesTags: ["Purchase"] }),
    supplier: b.query<T.SupplierDetail, string>({ query: (id) => `/suppliers/${id}`, providesTags: ["Purchase", "Stock"] }),
    saveSupplier: b.mutation<T.Supplier, { id: string; name: string; contact: string; email: string; city: string; leadDays: number }>({ query: ({ id, ...x }) => (id ? put(`/suppliers/${id}`, x) : post("/suppliers", x)), invalidatesTags: ["Purchase", "Log"] }),
    purchases: b.query<T.PurchaseOrderList, { q: string; status: string }>({ query: (f) => ({ url: "/purchase-orders", params: params(f) }), providesTags: ["Purchase"] }),
    purchase: b.query<T.PurchaseOrder, string>({ query: (id) => `/purchase-orders/${id}`, providesTags: ["Purchase"] }),
    addPurchase: b.mutation<T.PurchaseOrder, { supplierId: string; lines: { itemId: string; qty: number }[]; send: boolean }>({ query: (x) => post("/purchase-orders", x), invalidatesTags: ["Purchase", "Stock", "Agent", "Home", "Log"] }),
    movePurchase: b.mutation<T.PurchaseOrder, { id: string; action: "SEND" | "CANCEL" }>({ query: ({ id, action }) => post(`/purchase-orders/${id}/move`, { action }), invalidatesTags: ["Purchase", "Stock", "Home", "Log"] }),
    receive: b.mutation<T.PurchaseOrder, { id: string; lines: { lineId: string; qty: number }[] }>({ query: ({ id, lines }) => post(`/purchase-orders/${id}/receive`, { lines }), invalidatesTags: ["Purchase", "Stock", "Home", "Log"] }),

    /* Sales and finance */
    customers: b.query<T.CustomerList, void>({ query: () => "/customers", providesTags: ["Sale", "Money"] }),
    customer: b.query<T.CustomerDetail, string>({ query: (id) => `/customers/${id}`, providesTags: ["Sale", "Money"] }),
    saveCustomer: b.mutation<T.Customer, { id: string; name: string; contact: string; email: string; city: string; terms: number }>({ query: ({ id, ...x }) => (id ? put(`/customers/${id}`, x) : post("/customers", x)), invalidatesTags: ["Sale", "Log"] }),
    products: b.query<T.ProductList, void>({ query: () => "/products", providesTags: ["Price"] }),
    setPrice: b.mutation<T.Product, { sku: string; price: number }>({ query: ({ sku, price }) => put(`/products/${encodeURIComponent(sku)}/price`, { price }), invalidatesTags: ["Price", "Agent", "Log"] }),
    quotes: b.query<T.QuoteList, string>({ query: (status) => ({ url: "/quotes", params: params({ status }) }), providesTags: ["Sale"] }),
    quote: b.query<T.Quote, string>({ query: (id) => `/quotes/${id}`, providesTags: ["Sale"] }),
    saveQuote: b.mutation<T.Quote, { id: string; customerId: string; validUntil: string; wanted: string; note: string; lines: T.NewLine[] }>({ query: ({ id, ...x }) => (id ? put(`/quotes/${id}`, x) : post("/quotes", x)), invalidatesTags: ["Sale", "Home", "Log"] }),
    moveQuote: b.mutation<T.Quote, { id: string; action: "SEND" | "WIN" | "LOSE" }>({ query: ({ id, action }) => post(`/quotes/${id}/move`, { action }), invalidatesTags: ["Sale", "Home", "Log"] }),
    orders: b.query<T.OrderPage, { q: string; status: string; page: number }>({ query: (f) => ({ url: "/orders", params: params(f) }), providesTags: ["Sale"] }),
    order: b.query<T.Order, string>({ query: (id) => `/orders/${id}`, providesTags: ["Sale"] }),
    moveOrder: b.mutation<T.Order, { id: string; action: "plan" | "ship" | "cancel" }>({ query: ({ id, action }) => post(`/orders/${id}/${action}`), invalidatesTags: ["Sale", "Money", "Work", "Stock", "Home", "Log"] }),
    invoices: b.query<T.InvoiceList, string>({ query: (status) => ({ url: "/invoices", params: params({ status }) }), providesTags: ["Money"] }),
    invoice: b.query<T.Invoice, string>({ query: (id) => `/invoices/${id}`, providesTags: ["Money"] }),
    pay: b.mutation<T.Invoice, { id: string; amount: number; method: string; key: string }>({ query: ({ id, ...x }) => post(`/invoices/${id}/payments`, x), invalidatesTags: ["Money", "Home", "Log"] }),
    payments: b.query<T.PaymentList, void>({ query: () => "/payments", providesTags: ["Money"] }),
    jobCosts: b.query<{ jobs: T.JobCost[] }, number>({ query: (days) => `/job-costs?days=${days}`, providesTags: ["Work"] }),

    /* Agents */
    agents: b.query<T.AgentList, void>({ query: () => "/agents", providesTags: ["Agent"] }),
    suggestions: b.query<T.SuggestionList, "PENDING" | "DECIDED">({ query: (status) => `/agents/suggestions?status=${status}`, providesTags: ["Agent"] }),
    // A failed approval changes the list too: the suggestion may have become out of date.
    decide: b.mutation<T.Suggestion, { id: string; approve: boolean; reason?: string }>({ query: ({ id, approve, reason = "" }) => post(`/agents/suggestions/${id}/decide`, { approve, reason }), invalidatesTags: ALL }),
    look: b.mutation<T.SuggestionList, void>({ query: () => post("/agents/look"), invalidatesTags: ["Agent", "Home"] }),
    saveAgent: b.mutation<T.Agent, { kind: string; enabled: boolean; automatic: boolean; limit: number }>({ query: ({ kind, ...x }) => put(`/agents/${kind}`, x), invalidatesTags: ["Agent", "Log"] }),
    ask: b.mutation<T.Answer, string>({ query: (text) => post("/agents/ask", { text }) }),

    /* Settings */
    people: b.query<T.UserList, void>({ query: () => "/people", providesTags: ["People"] }),
    changePerson: b.mutation<T.User, { id: string; role?: T.Role; active?: boolean }>({ query: ({ id, ...x }) => patch(`/people/${id}`, x), invalidatesTags: ["People", "Log"] }),
    invites: b.query<T.InviteList, void>({ query: () => "/invites", providesTags: ["People"] }),
    sendInvite: b.mutation<T.NewInvite, { email: string; role: T.Role }>({ query: (x) => post("/invites", x), invalidatesTags: ["People", "Log"] }),
    dropInvite: b.mutation<unknown, string>({ query: (id) => del(`/invites/${id}`), invalidatesTags: ["People", "Log"] }),
    saveCompany: b.mutation<T.Company, { name: string; city: string }>({ query: (x) => put("/company", x), invalidatesTags: ["Me", "Log"] }),
    roles: b.query<T.RoleTable, void>({ query: () => "/roles", keepUnusedDataFor: 3600 }),
    activity: b.query<T.ActivityPage, { q?: string; area?: string; target?: string; page?: number }>({ query: (f) => ({ url: "/activity", params: params(f) }), providesTags: ["Log"] }),
    services: b.query<T.Services, void>({ query: () => "/services", keepUnusedDataFor: 0 }),
  }),
});
export const allows = (level: T.Level | undefined, need: T.Level = "view") => level === "edit" || (need === "view" && level === "view");
