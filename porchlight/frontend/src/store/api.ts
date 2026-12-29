import { type BaseQueryFn, createApi, type FetchArgs, fetchBaseQuery, type FetchBaseQueryError } from "@reduxjs/toolkit/query/react";
import { toast } from "sonner";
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
const get = (url: string, o: Filter = {}) => ({ url, params: Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && v !== "ALL" && v !== 0)) as Record<string, string> });
const post = (url: string, body: unknown = {}) => ({ url, method: "POST", body });
const patch = (url: string, body: unknown) => ({ url, method: "PATCH", body });
const del = (url: string) => ({ url, method: "DELETE" });

type Ok = { ok: true };
type Id = { id: string };
export type PeopleFilter = { q?: string; show?: "ALL" | "WAITING" | "NEW" | "CUSTOMER" | "ALONE"; page?: number };
export type TalkFilter = { q?: string; channel?: "ALL" | T.Channel; outcome?: "ALL" | T.Outcome; page?: number };
export type PersonChange = Partial<{ name: string; phone: string; email: string; address: string; want: string; kind: T.PersonKind; step: string; leaveAlone: boolean; waiting: false; facts: T.Fact[] }>;
export type Customer = "patio" | "question" | "price" | "tree" | "letter" | "stop";
export type VisitorShop = { name: string; owner: string; phone: string; about: string; address: string; hours: T.Hours; timezone: string; paused: boolean };

/*
 * One API for the whole app. A query says which data it shows (providesTags). The server says over a live connection
 * which data has changed, and RTK Query then loads the lists that are on the screen again. So a mutation only names
 * its tags for the person who pressed the button, in case the live connection is away.
 */
export const api = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: ["Me", "Home", "People", "Talks", "Talk", "Visits", "Answers", "Team", "Notices", "Finder", "Scenes", "Shop", "Results"],
  refetchOnReconnect: true,
  keepUnusedDataFor: 120,
  endpoints: (b) => ({
    /* Signing in */
    start: b.query<T.Start, void>({ query: () => "/auth/state" }),
    setup: b.mutation<Ok, { shop: string; timezone: string; phone: string; about: string; name: string; email: string; password: string }>({ query: (x) => post("/auth/setup", x) }),
    login: b.mutation<Ok, { email: string; password: string }>({ query: (x) => post("/auth/login", x) }),
    logout: b.mutation<Ok, void>({ query: () => post("/auth/logout") }),
    me: b.query<T.Me, void>({
      query: () => "/me",
      providesTags: ["Me", "Shop"],
      /** As long as the app is open, the server tells what has changed. */
      async onCacheEntryAdded(_, { cacheDataLoaded, cacheEntryRemoved, dispatch }) {
        let line: EventSource | undefined;
        try {
          await cacheDataLoaded;
          line = new EventSource("/api/live");
          let lost = false;
          const at = (live: boolean) => dispatch({ type: "ui/heard", payload: live });
          line.onopen = () => {
            at(true);
            // Something may have happened while the line was cut.
            if (lost) dispatch(api.util.invalidateTags(["Me", "Home", "People", "Talks", "Talk", "Visits", "Answers", "Team", "Notices", "Finder", "Scenes"]));
            lost = false;
          };
          line.onerror = () => {
            lost = true;
            at(false);
          };
          line.onmessage = ({ data }) => {
            const piece = JSON.parse(data as string) as T.LivePiece;
            dispatch(api.util.invalidateTags([...piece.tags, ...(piece.tags.some((t) => t !== "Scenes" && t !== "Results") ? (["Me"] as const) : []), ...(piece.talkId ? [{ type: "Talk" as const, id: piece.talkId }] : [])]));
            if (piece.toast) news(piece.toast);
          };
        } catch {
          // Nobody is signed in, or the page was left before the answer came.
        }
        await cacheEntryRemoved;
        line?.close();
      },
    }),
    changeMe: b.mutation<Ok, { name?: string; phone?: string; job?: string }>({ query: (x) => patch("/me", x), invalidatesTags: ["Me", "Team"] }),
    password: b.mutation<Ok, { current: string; next: string }>({ query: (x) => post("/me/password", x) }),

    /* Every day */
    home: b.query<T.Home, void>({ query: () => "/home", providesTags: ["Home"] }),
    results: b.query<T.Results, { from: string; to: string }>({ query: (f) => get("/results", f), providesTags: ["Results"] }),
    notices: b.query<T.NoticeView[], void>({ query: () => "/notices", providesTags: ["Notices"] }),
    seen: b.mutation<Ok, void>({ query: () => post("/notices/seen"), invalidatesTags: ["Me"] }),
    scenes: b.query<T.Scenes, { topic?: string }>({ query: (f) => get("/scenes", f), providesTags: ["Scenes"] }),

    /* People */
    people: b.query<T.People, PeopleFilter>({ query: (f) => get("/people", f), providesTags: ["People"] }),
    person: b.query<T.PersonView, string>({ query: (id) => `/people/${id}`, providesTags: ["People"] }),
    addPerson: b.mutation<Id, { name: string; phone: string; email: string; address: string; want: string }>({ query: (x) => post("/people", x), invalidatesTags: ["People"] }),
    changePerson: b.mutation<Ok, PersonChange & Id>({
      query: ({ id, ...x }) => patch(`/people/${id}`, x),
      invalidatesTags: ["People", "Home", "Me"],
    }),
    dropPerson: b.mutation<Ok, string>({ query: (id) => del(`/people/${id}`), invalidatesTags: ["People", "Talks", "Visits", "Home", "Me"] }),

    /* Conversations */
    talks: b.query<T.Talks, TalkFilter>({ query: (f) => get("/talks", f), providesTags: ["Talks"] }),
    talk: b.query<T.TalkView, string>({ query: (id) => `/talks/${id}`, providesTags: (_r, _e, id) => [{ type: "Talk", id }] }),
    rate: b.mutation<Ok, { id: string; rating: 1 | -1 | null; note?: string }>({
      query: ({ id, ...x }) => patch(`/talks/${id}/rating`, x),
      async onQueryStarted({ id, rating, note }, { dispatch, queryFulfilled }) {
        const done = dispatch(api.util.updateQueryData("talk", id, (d) => {
          d.rating = rating;
          if (note !== undefined) d.ratingNote = note;
        }));
        await queryFulfilled.catch(done.undo);
      },
    }),
    say: b.mutation<Ok, { id: string; text: string }>({ query: ({ id, text }) => post(`/talks/${id}/lines`, { text }), invalidatesTags: (_r, _e, { id }) => [{ type: "Talk", id }, "Talks"] }),
    hand: b.mutation<Ok, { id: string; taken: boolean }>({ query: ({ id, taken }) => patch(`/talks/${id}/hand`, { taken }), invalidatesTags: (_r, _e, { id }) => [{ type: "Talk", id }] }),
    endTalk: b.mutation<Ok, string>({ query: (id) => post(`/talks/${id}/end`), invalidatesTags: (_r, _e, id) => [{ type: "Talk", id }, "Talks"] }),

    /* Calendar */
    visits: b.query<T.VisitView[], { from: string; to: string }>({ query: (f) => get("/visits", f), providesTags: ["Visits"] }),
    addVisit: b.mutation<Id, { personId: string; title: string; place: string; start: string; minutes: number }>({ query: (x) => post("/visits", x), invalidatesTags: ["Visits", "Home", "People"] }),
    changeVisit: b.mutation<Ok, { id: string; title?: string; place?: string; start?: string; minutes?: number; state?: T.VisitState }>({ query: ({ id, ...x }) => patch(`/visits/${id}`, x), invalidatesTags: ["Visits", "Home", "People"] }),
    visitPage: b.query<T.VisitPage, string>({ query: (token) => `/visit-links/${encodeURIComponent(token)}` }),
    answerVisit: b.mutation<T.VisitPage, { token: string; coming: boolean }>({
      query: ({ token, coming }) => post(`/visit-links/${encodeURIComponent(token)}`, { coming }),
      async onQueryStarted({ token }, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled.catch(() => ({ data: null }));
        if (data?.shop) dispatch(api.util.upsertQueryData("visitPage", token, data));
      },
    }),

    /* The team of helpers */
    team: b.query<T.HelperView[], void>({ query: () => "/team", providesTags: ["Team"] }),
    changeHelper: b.mutation<Ok, { id: T.HelperId; on?: boolean } & Partial<T.HelperSettings>>({
      query: ({ id, ...x }) => patch(`/team/helpers/${id}`, x),
      // A switch moves at once, and goes back if the server says no.
      async onQueryStarted({ id, on, ...settings }, { dispatch, queryFulfilled }) {
        const done = dispatch(api.util.updateQueryData("team", undefined, (d) => {
          const h = d.find((x) => x.id === id);
          if (!h) return;
          if (on !== undefined) h.on = on;
          Object.assign(h.settings, settings);
        }));
        await queryFulfilled.catch(done.undo);
      },
    }),
    changeRules: b.mutation<Ok, T.Rules>({ query: (x) => patch("/team/rules", x), invalidatesTags: ["Me"] }),
    alone: b.query<T.PersonLine[], void>({ query: () => "/team/alone", providesTags: ["People"] }),
    finder: b.query<T.Finder, void>({ query: () => "/team/finder", providesTags: ["Finder"] }),
    changeLead: b.mutation<Ok, { id: string; subject: string; body: string }>({ query: ({ id, ...x }) => patch(`/team/finder/${id}`, x), invalidatesTags: ["Finder"] }),
    sendLeads: b.mutation<unknown, string[]>({ query: (ids) => post("/team/finder/send", { ids }), invalidatesTags: ["Finder", "Team"] }),
    skipLeads: b.mutation<unknown, string[]>({ query: (ids) => post("/team/finder/skip", { ids }), invalidatesTags: ["Finder"] }),
    lookups: b.query<{ lookups: T.LookupView[]; week: number; before: number }, void>({ query: () => "/team/lookups", providesTags: ["Team"] }),
    inviteLookup: b.mutation<Id, string>({ query: (id) => post(`/team/lookups/${id}/letter`), invalidatesTags: ["Finder"] }),

    /* What the helpers may say */
    answers: b.query<{ waiting: T.AnswerView[]; approved: T.AnswerView[]; refused: T.AnswerView[] }, void>({ query: () => "/answers", providesTags: ["Answers"] }),
    addAnswer: b.mutation<Id, { question: string; text: string }>({ query: (x) => post("/answers", x), invalidatesTags: ["Answers"] }),
    changeAnswer: b.mutation<{ ok: true; told: number }, { id: string; question?: string; text?: string; state?: T.AnswerState; tell?: boolean }>({ query: ({ id, ...x }) => patch(`/answers/${id}`, x), invalidatesTags: ["Answers", "Home", "Me"] }),
    dropAnswer: b.mutation<Ok, string>({ query: (id) => del(`/answers/${id}`), invalidatesTags: ["Answers"] }),

    /* The shop */
    changeShop: b.mutation<Ok, Partial<Pick<T.ShopView, "name" | "owner" | "timezone" | "phone" | "website" | "address" | "about" | "hours" | "info" | "alerts" | "plan">>>({ query: (x) => patch("/shop", x), invalidatesTags: ["Me"] }),
    lights: b.mutation<Ok, boolean>({
      query: (on) => post(on ? "/shop/resume" : "/shop/pause"),
      async onQueryStarted(on, { dispatch, queryFulfilled }) {
        const done = dispatch(api.util.updateQueryData("me", undefined, (d) => void (d.shop.paused = !on)));
        await queryFulfilled.catch(done.undo);
      },
      invalidatesTags: ["Me", "Team"],
    }),
    members: b.query<T.Member[], void>({ query: () => "/shop/members", providesTags: ["Shop"] }),
    addMember: b.mutation<T.Member, { name: string; email: string; password: string; role: T.Role; job: string; phone: string }>({ query: (x) => post("/shop/members", x), invalidatesTags: ["Shop"] }),
    changeMember: b.mutation<unknown, { id: string; name?: string; role?: T.Role; job?: string; phone?: string; active?: boolean }>({ query: ({ id, ...x }) => patch(`/shop/members/${id}`, x), invalidatesTags: ["Shop"] }),
    orderMembers: b.mutation<unknown, string[]>({
      query: (ids) => post("/shop/members/order", { ids }),
      async onQueryStarted(ids, { dispatch, queryFulfilled }) {
        const done = dispatch(api.util.updateQueryData("members", undefined, (d) => void d.sort((x, y) => (ids.indexOf(x.id) + 1 || 99) - (ids.indexOf(y.id) + 1 || 99))));
        await queryFulfilled.catch(done.undo);
      },
      invalidatesTags: ["Shop"],
    }),

    /* Practice */
    pretend: b.mutation<Id, Customer>({ query: (who) => post("/practice/customers", { who }), invalidatesTags: ["Talks"] }),
    tryHelper: b.mutation<{ id: string; token: string }, T.HelperId>({ query: (helper) => post("/practice/talks", { helper }) }),

    /* For customers, without a sign-in */
    visitorShop: b.query<VisitorShop, void>({ query: () => "/visitor/shop" }),
    visitorTalk: b.query<T.VisitorTalk, string>({
      query: (token) => `/visitor/talks/${encodeURIComponent(token)}`,
      /** The server says "changed" whenever there is a new line. */
      async onCacheEntryAdded(token, { cacheDataLoaded, cacheEntryRemoved, dispatch }) {
        let line: EventSource | undefined;
        try {
          await cacheDataLoaded;
          line = new EventSource(`/api/visitor/talks/${encodeURIComponent(token)}/live`);
          const again = () => dispatch(api.endpoints.visitorTalk.initiate(token, { forceRefetch: true, subscribe: false }));
          line.onmessage = again;
          line.onopen = again;
        } catch {
          // The page was left before the conversation was there.
        }
        await cacheEntryRemoved;
        line?.close();
      },
      keepUnusedDataFor: 5,
    }),
    startTalk: b.mutation<T.VisitorTalk, { channel: "PHONE" | "CHAT"; text?: string; phone?: string }>({ query: (x) => post("/visitor/talks", x), onQueryStarted: keepTalk }),
    writeLetter: b.mutation<T.VisitorTalk, { name: string; email: string; subject: string; text: string }>({ query: (x) => post("/visitor/letters", x), onQueryStarted: keepTalk }),
    visitorSay: b.mutation<T.VisitorTalk, { token: string; text: string }>({
      query: ({ token, text }) => post(`/visitor/talks/${encodeURIComponent(token)}/lines`, { text }),
      async onQueryStarted({ token, text }, { dispatch, queryFulfilled }) {
        // The own line stands there at once.
        const done = dispatch(api.util.updateQueryData("visitorTalk", token, (d) => {
          const last = d.lines.at(-1);
          d.lines.push({ id: `mine-${d.lines.length}`, who: "PERSON", text, at: new Date().toISOString(), second: last?.second ?? 0 });
          d.typing = true;
        }));
        await queryFulfilled.then(({ data }) => dispatch(api.util.upsertQueryData("visitorTalk", token, data)), done.undo);
      },
    }),
    visitorEnd: b.mutation<unknown, string>({ query: (token) => post(`/visitor/talks/${encodeURIComponent(token)}/end`) }),
  }),
});

/** A new conversation goes straight into the cache, so its page does not have to ask for it. */
async function keepTalk(_: unknown, { dispatch, queryFulfilled }: { dispatch: (a: never) => unknown; queryFulfilled: Promise<{ data: T.VisitorTalk }> }) {
  const got = await queryFulfilled.catch(() => null);
  if (got) dispatch(api.util.upsertQueryData("visitorTalk", got.data.token, got.data) as never);
}
/** A small message in the corner. Pressing it goes there. */
function news({ title, detail, href }: NonNullable<T.LivePiece["toast"]>) {
  toast(title, { description: detail, action: { label: "Open", onClick: () => window.dispatchEvent(new CustomEvent("go", { detail: href })) } });
}
