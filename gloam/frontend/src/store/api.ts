import { type BaseQueryFn, createApi, type FetchArgs, fetchBaseQuery, type FetchBaseQueryError } from "@reduxjs/toolkit/query/react";
import type * as T from "@/gen/views";
import type { Problem } from "@/lib/problem";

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

type Filter = Record<string, string | number | boolean | undefined>;
/** Leaves out empty filters, so the same question always has the same address and cache entry. */
const get = (url: string, o: Filter = {}) => ({ url, params: Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && v !== 0 && v !== false)) as Record<string, string> });
const post = (url: string, body: unknown = {}) => ({ url, method: "POST", body });
const patch = (url: string, body: unknown) => ({ url, method: "PATCH", body });
const del = (url: string) => ({ url, method: "DELETE" });

export type FileFilter = { q?: string; kind?: T.FileKind | ""; projectId?: string; starred?: boolean; sort?: "new" | "name" | "size"; page?: number };
export type NewAgent = Pick<T.AgentView, "kind" | "name" | "instructions" | "schedule" | "askFirst" | "active" | "threshold"> & { about?: string; fileId: string | null };
type Ok = { ok: true };
/** The server counts pages from 0, people count from 1. */
const zero = <T extends { page?: number }>(f: T) => ({ ...f, page: (f.page ?? 1) - 1 });
const one = <T extends { page: number }>(r: T): T => ({ ...r, page: r.page + 1 });

/*
 * One API for the whole app. A query says which data it shows (providesTags) and a mutation
 * says what it changes (invalidatesTags). RTK Query then loads the right lists again.
 */
export const api = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: ["Me", "People", "Chat", "Chats", "File", "Doc", "Project", "Agent", "Run", "Mail", "Usage", "Notice", "Memory", "Log"],
  refetchOnReconnect: true,
  keepUnusedDataFor: 120,
  endpoints: (b) => ({
    /* Signing in */
    start: b.query<T.Start, void>({ query: () => "/auth/state" }),
    setup: b.mutation<Ok, { workspace: string; timezone: string; name: string; email: string; password: string }>({ query: (x) => post("/auth/setup", x) }),
    login: b.mutation<Ok, { email: string; password: string }>({ query: (x) => post("/auth/login", x) }),
    logout: b.mutation<Ok, void>({ query: () => post("/auth/logout") }),
    invite: b.query<{ email: string; role: T.Role; invitedBy: string; workspace: string }, string>({ query: (token) => `/auth/invite/${encodeURIComponent(token)}`, keepUnusedDataFor: 0 }),
    join: b.mutation<Ok, { token: string; name: string; password: string }>({ query: ({ token, ...x }) => post(`/auth/invite/${encodeURIComponent(token)}`, x) }),

    /* Me */
    me: b.query<T.Me, void>({ query: () => "/me", providesTags: ["Me"] }),
    changeMe: b.mutation<Ok, Partial<T.Prefs> & { name?: string }>({
      query: (x) => patch("/me", x),
      // Colours and the sky change at once, and go back if the server says no.
      async onQueryStarted({ name, ...prefs }, { dispatch, queryFulfilled }) {
        const done = dispatch(api.util.updateQueryData("me", undefined, (d) => {
          Object.assign(d.prefs, prefs);
          if (name) d.user.name = name;
        }));
        await queryFulfilled.catch(done.undo);
      },
    }),
    password: b.mutation<Ok, { current: string; next: string }>({ query: (x) => post("/me/password", x), invalidatesTags: ["Me"] }),
    devices: b.query<T.DeviceView[], void>({ query: () => "/me/devices", providesTags: ["Me"] }),
    signOutDevice: b.mutation<Ok, string>({ query: (id) => del(`/me/devices/${id}`), invalidatesTags: ["Me"] }),
    memories: b.query<T.MemoryView[], void>({ query: () => "/me/memories", providesTags: ["Memory"] }),
    addMemory: b.mutation<Ok, string>({ query: (text) => post("/me/memories", { text }), invalidatesTags: ["Memory"] }),
    dropMemory: b.mutation<Ok, string | undefined>({ query: (id) => del(id ? `/me/memories/${id}` : "/me/memories"), invalidatesTags: ["Memory"] }),

    /* Everywhere */
    models: b.query<T.Models, void>({ query: () => "/models" }),
    search: b.query<T.Hit[], string>({ query: (q) => get("/search", { q }), keepUnusedDataFor: 30 }),
    notices: b.query<T.NoticeView[], void>({ query: () => "/notices", providesTags: ["Notice"] }),
    seen: b.mutation<Ok, void>({ query: () => post("/notices/seen") }),

    /* Chats. The answers themselves come through lib/stream. */
    chats: b.query<T.ChatLine[], { q?: string }>({ query: (f) => get("/chats", f), providesTags: ["Chats"] }),
    chat: b.query<T.ChatView, string>({ query: (id) => `/chats/${id}`, providesTags: (_r, _e, id) => [{ type: "Chat", id }] }),
    changeChat: b.mutation<Ok, { id: string; title?: string; pinned?: boolean; projectId?: string | null }>({ query: ({ id, ...x }) => patch(`/chats/${id}`, x), invalidatesTags: (_r, _e, { id }) => ["Chats", "Project", { type: "Chat", id }] }),
    dropChat: b.mutation<Ok, string>({ query: (id) => del(`/chats/${id}`), invalidatesTags: ["Chats", "Project"] }),
    shareChat: b.mutation<{ token: string | null }, { id: string; on: boolean }>({ query: ({ id, on }) => post(`/chats/${id}/share`, { on }), invalidatesTags: (_r, _e, { id }) => ["Chats", { type: "Chat", id }] }),
    shared: b.query<T.SharedChat, string>({ query: (token) => `/shared/${encodeURIComponent(token)}` }),
    rate: b.mutation<Ok, { chatId: string; id: string; feedback: number }>({
      query: ({ id, feedback }) => post(`/messages/${id}/feedback`, { feedback }),
      async onQueryStarted({ chatId, id, feedback }, { dispatch, queryFulfilled }) {
        const done = dispatch(api.util.updateQueryData("chat", chatId, (d) => {
          const m = d.messages.find((x) => x.id === id);
          if (m) m.feedback = feedback;
        }));
        await queryFulfilled.catch(done.undo);
      },
    }),

    /* Library */
    files: b.query<T.FileList, FileFilter>({ query: (f) => get("/files", zero(f)), transformResponse: one<T.FileList>, providesTags: ["File"] }),
    file: b.query<T.FileDetail, string>({ query: (id) => `/files/${id}`, providesTags: ["File"] }),
    sheet: b.query<T.SheetView, { id: string; page: number }>({ query: ({ id, page }) => get(`/files/${id}/table`, zero({ page })), transformResponse: one<T.SheetView>, providesTags: ["File"] }),
    upload: b.mutation<T.FileView[], { files: File[]; projectId?: string }>({
      query: ({ files, projectId }) => {
        const body = new FormData();
        if (projectId) body.append("projectId", projectId);
        for (const f of files) body.append("files", f);
        return { url: "/files", method: "POST", body };
      },
      invalidatesTags: ["File", "Project"],
    }),
    changeFile: b.mutation<T.FileView, { id: string; name?: string; starred?: boolean; projectId?: string | null }>({ query: ({ id, ...x }) => patch(`/files/${id}`, x), invalidatesTags: ["File", "Project"] }),
    dropFiles: b.mutation<Ok, string[]>({ query: (ids) => post("/files/delete", { ids }), invalidatesTags: ["File", "Project"] }),
    draw: b.mutation<T.Recipe[], { prompt: string; seed: number; form?: T.PictureForm; ratio?: T.Recipe["ratio"] }>({ query: (x) => post("/pictures", x), invalidatesTags: ["Usage", "Me"] }),
    changePicture: b.mutation<T.Recipe, { recipe: T.Recipe; wish: string }>({ query: (x) => post("/pictures/change", x), invalidatesTags: ["Usage", "Me"] }),
    keepPicture: b.mutation<T.FileView, { recipe: T.Recipe; projectId?: string | null }>({ query: (x) => post("/pictures/keep", x), invalidatesTags: ["File", "Project"] }),

    /* Documents */
    docs: b.query<T.DocLine[], { q?: string }>({ query: (f) => get("/documents", f), providesTags: ["Doc"] }),
    doc: b.query<T.DocView, string>({ query: (id) => `/documents/${id}`, providesTags: (_r, _e, id) => [{ type: "Doc", id }] }),
    addDoc: b.mutation<{ id: string }, { title: string; blocks?: T.DocBlock[]; projectId?: string | null; chatId?: string }>({ query: (x) => post("/documents", x), invalidatesTags: ["Doc", "Project"] }),
    // The page of the document keeps what is typed. Only the lists load again.
    saveDoc: b.mutation<{ version: number }, { id: string; version: number; title?: string; blocks?: T.DocBlock[]; projectId?: string | null }>({ query: ({ id, ...x }) => patch(`/documents/${id}`, x), invalidatesTags: ["Project", { type: "Doc", id: "versions" }] }),
    dropDoc: b.mutation<Ok, string>({ query: (id) => del(`/documents/${id}`), invalidatesTags: ["Doc", "Project"] }),
    suggest: b.mutation<T.Suggestion, { id: string; wish: string; ids: string[]; model?: string }>({ query: ({ id, ...x }) => post(`/documents/${id}/suggest`, x), invalidatesTags: ["Usage", "Me"] }),
    versions: b.query<T.VersionView[], string>({ query: (id) => `/documents/${id}/versions`, providesTags: [{ type: "Doc", id: "versions" }] }),
    restore: b.mutation<{ version: number }, { id: string; version: number }>({ query: ({ id, version }) => post(`/documents/${id}/restore`, { version }), invalidatesTags: ["Doc"] }),

    /* Projects */
    projects: b.query<T.ProjectLine[], void>({ query: () => "/projects", providesTags: ["Project"] }),
    project: b.query<T.ProjectView, string>({ query: (id) => `/projects/${id}`, providesTags: ["Project"] }),
    addProject: b.mutation<{ id: string }, { name: string; about: string; hue: number }>({ query: (x) => post("/projects", x), invalidatesTags: ["Project"] }),
    changeProject: b.mutation<Ok, { id: string; name?: string; about?: string; instructions?: string; hue?: number }>({ query: ({ id, ...x }) => patch(`/projects/${id}`, x), invalidatesTags: ["Project", "Chats"] }),
    dropProject: b.mutation<Ok, string>({ query: (id) => del(`/projects/${id}`), invalidatesTags: ["Project", "Chats", "File", "Doc"] }),

    /* Agents */
    agents: b.query<T.AgentsView, void>({ query: () => "/agents", providesTags: ["Agent"] }),
    agent: b.query<T.AgentView, string>({ query: (id) => `/agents/${id}`, providesTags: ["Agent"] }),
    templates: b.query<T.AgentTemplate[], void>({ query: () => "/agents/templates" }),
    addAgent: b.mutation<{ id: string }, NewAgent>({ query: (x) => post("/agents", x), invalidatesTags: ["Agent", "Usage"] }),
    changeAgent: b.mutation<Ok, Partial<Omit<NewAgent, "kind">> & { id: string }>({ query: ({ id, ...x }) => patch(`/agents/${id}`, x), invalidatesTags: ["Agent", "Usage"] }),
    dropAgent: b.mutation<Ok, string>({ query: (id) => del(`/agents/${id}`), invalidatesTags: ["Agent", "Run", "Usage", "Me"] }),
    runAgent: b.mutation<{ id: number }, string>({ query: (id) => post(`/agents/${id}/run`), invalidatesTags: ["Agent", "Run"] }),
    runs: b.query<T.RunLine[], { agentId?: string; state?: T.RunState | "" }>({ query: (f) => get("/runs", f), providesTags: ["Run"] }),
    run: b.query<T.RunView, number>({ query: (id) => `/runs/${id}`, providesTags: ["Run"] }),
    stopRun: b.mutation<Ok, number>({ query: (id) => post(`/runs/${id}/stop`), invalidatesTags: ["Run", "Agent", "Me"] }),
    approvals: b.query<T.ApprovalView[], void>({ query: () => "/approvals", providesTags: ["Run"] }),
    decide: b.mutation<{ left: number }, { id: string; yes: boolean; subject?: string; body?: string }>({ query: ({ id, ...x }) => post(`/approvals/${id}`, x), invalidatesTags: ["Run", "Agent", "Me", "Mail", "File"] }),

    /* Mail */
    mail: b.query<{ mails: T.MailView[]; unread: number; open: number }, { box?: "IN" | "SENT"; label?: T.MailLabel | ""; open?: boolean; q?: string }>({ query: (f) => get("/mail", f), providesTags: ["Mail"] }),
    changeMail: b.mutation<Ok, { id: string; read?: boolean; label?: T.MailLabel }>({ query: ({ id, ...x }) => patch(`/mail/${id}`, x), invalidatesTags: ["Mail"] }),
    mailDraft: b.query<{ subject: string; body: string; question: string }, string>({ query: (id) => `/mail/${id}/draft` }),
    answerMail: b.mutation<Ok, { id: string; subject: string; body: string }>({ query: ({ id, ...x }) => post(`/mail/${id}/answer`, x), invalidatesTags: ["Mail"] }),

    /* The workspace */
    usage: b.query<T.UsageView, number>({ query: (days) => get("/usage", { days }), providesTags: ["Usage"] }),
    people: b.query<T.People, void>({ query: () => "/people", providesTags: ["People"] }),
    sendInvite: b.mutation<{ token: string }, { email: string; role: T.Role }>({ query: (x) => post("/invites", x), invalidatesTags: ["People"] }),
    dropInvite: b.mutation<Ok, string>({ query: (id) => del(`/invites/${id}`), invalidatesTags: ["People"] }),
    changePerson: b.mutation<Ok, { id: string; role?: T.Role; active?: boolean }>({ query: ({ id, ...x }) => patch(`/people/${id}`, x), invalidatesTags: ["People", "Agent", "Me"] }),
    changeWorkspace: b.mutation<Ok, { name?: string; timezone?: string; plan?: T.PlanId }>({ query: (x) => patch("/workspace", x), invalidatesTags: ["Me", "Usage", "Agent", "File"] }),
    plans: b.query<T.PlanView[], void>({ query: () => "/plans" }),
    audit: b.query<T.AuditPage, { q?: string; page?: number }>({ query: (f) => get("/audit", zero(f)), transformResponse: one<T.AuditPage>, providesTags: ["Log"], keepUnusedDataFor: 0 }),
  }),
});
