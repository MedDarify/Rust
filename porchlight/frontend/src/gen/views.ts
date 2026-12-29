/** Everything the web app gets from the server. "npm run types" copies this file to the front end. */
export type HelperId =
    | "phone"
    | "chat"
    | "email"
    | "finder"
    | "visitors"
    | "reminders";
export type Channel = "PHONE" | "CHAT" | "EMAIL" | "TEXT";
export type Who = "PERSON" | "HELPER" | "OWNER";
export type Role = "OWNER" | "STAFF";
export type PlanId = "SOLO" | "SHOP" | "BUSY";
export type PersonKind = "NEW" | "CUSTOMER";
export type VisitState = "BOOKED" | "CONFIRMED" | "DONE" | "CANCELLED";
export type LeadState = "WAITING" | "SENT" | "OPENED" | "REPLIED" | "SKIPPED";
export type AnswerState = "WAITING" | "APPROVED" | "REFUSED";
export type Outcome = "BOOKED" | "HANDED" | "ANSWERED";
export type Trade =
    | "CAFE"
    | "SCHOOL"
    | "HOTEL"
    | "CLINIC"
    | "SHOP"
    | "OFFICE"
    | "HOME";
export type Fact = { label: string; value: string };
export type Slot = { start: string; label: string };
export type Hours = ({ from: number; to: number } | null)[];
/** A drawn portrait: which skin, hair, shirt and so on. */
export type Face = {
    skin: number;
    hair: number;
    style: number;
    shirt: number;
    extra: number;
    back: number;
};
export type Info = { topic: string; text: string; source: string };
/** Minutes since midnight, how often a helper may try, and what the finder may do alone. */
export type Rules = {
    from: number;
    to: number;
    maxTries: number;
    outreach: "ASK" | "AUTO";
};
export type Alerts = {
    waiting: ("TEXT" | "EMAIL" | "SCREEN")[];
    answers: ("TEXT" | "EMAIL" | "SCREEN")[];
    visits: ("TEXT" | "EMAIL" | "SCREEN")[];
};
export type HelperSettings = {
    greeting: string;
    signature: string;
    book: boolean;
    askContact: boolean;
    hoursBefore: number;
};
export type Mark = { label: string; second: number };

export type Start = { ready: boolean; shop: string | null; sample: boolean };
export type Member = {
    id: string;
    name: string;
    email: string;
    role: Role;
    job: string;
    phone: string;
    face: Face;
    ring: number;
    active: boolean;
};
export type ShopView = {
    name: string;
    owner: string;
    timezone: string;
    offset: number;
    phone: string;
    website: string;
    address: string;
    about: string;
    hours: Hours;
    info: Info[];
    rules: Rules;
    alerts: Alerts;
    plan: PlanId;
    paused: boolean;
    sample: boolean;
};
export type Me = {
    user: Member;
    shop: ShopView;
    waiting: number;
    answers: number;
    unseen: number;
};
export type NoticeView = {
    id: string;
    kind: "PERSON" | "ANSWER" | "VISIT" | "TEAM";
    title: string;
    detail: string;
    href: string;
    at: string;
    fresh: boolean;
};

export type Mini = { id: string; name: string; face: Face };
export type PersonLine = Mini & {
    kind: PersonKind;
    channel: Channel | null;
    want: string;
    step: string;
    stepBy: string | null;
    waitingSince: string | null;
    phone: string | null;
    email: string | null;
    leaveAlone: boolean;
    lastSeen: string;
};
export type PersonView = PersonLine & {
    address: string;
    facts: Fact[];
    asks: string[];
    firstSeen: string;
    talks: TalkLine[];
    visits: VisitView[];
};
export type People = {
    total: number;
    waiting: number;
    customers: number;
    people: PersonLine[];
};

export type TalkLine = {
    id: string;
    person: Mini | null;
    channel: Channel;
    live: boolean;
    startedAt: string;
    lastAt: string;
    seconds: number;
    short: string;
    subject: string;
    outcome: Outcome;
    closed: boolean;
    test: boolean;
};
export type LineView = {
    id: string;
    who: Who;
    text: string;
    at: string;
    second: number;
};
export type TalkView = TalkLine & {
    lines: LineView[];
    marks: Mark[];
    rating: number | null;
    ratingNote: string;
    taken: boolean;
};
export type Talks = {
    counts: Record<Channel | "ALL", number>;
    talks: TalkLine[];
};
/** What the person on the other side sees. */
export type VisitorTalk = {
    token: string;
    live: boolean;
    /** A helper is thinking about an answer. */
    typing: boolean;
    channel: Channel;
    lines: LineView[];
};

export type VisitView = {
    id: string;
    person: Mini & { phone: string | null };
    title: string;
    place: string;
    start: string;
    end: string;
    day: string;
    minute: number;
    minutes: number;
    state: VisitState;
    by: "HELPER" | "OWNER";
    reminded: boolean;
};
export type VisitPage = {
    shop: string;
    phone: string;
    name: string;
    title: string;
    place: string;
    start: string;
    label: string;
    state: VisitState;
};

export type Asker = {
    personId: string | null;
    name: string;
    face: Face;
    channel: Channel;
    at: string;
};
export type AnswerView = {
    id: string;
    question: string;
    text: string;
    state: AnswerState;
    source: string;
    quotes: string[];
    askers: Asker[];
    uses: number;
    updatedAt: string;
};
export type HelperView = {
    id: HelperId;
    on: boolean;
    settings: HelperSettings;
    today: number;
    last7: number[];
    last: {
        name: string;
        face: Face | null;
        trade: Trade | null;
        line: string;
        at: string;
    } | null;
};
export type LeadView = {
    id: string;
    business: string;
    trade: Trade;
    place: string;
    email: string;
    reason: string;
    subject: string;
    body: string;
    state: LeadState;
    reply: string;
    at: string;
};
export type LookupView = {
    id: string;
    business: string;
    trade: Trade;
    place: string;
    page: string;
    pages: number;
    seconds: number;
    at: string;
};
export type Finder = { counts: Record<LeadState, number>; leads: LeadView[] };

export type DayCount = {
    day: string;
    PHONE: number;
    CHAT: number;
    EMAIL: number;
};
export type Home = {
    today: string;
    talked: { n: number; before: number };
    calls: { n: number; handed: number };
    booked: { n: number; tomorrow: number };
    waiting: { n: number; since: string | null };
    needs: PersonLine[];
    visits: VisitView[];
    week: DayCount[];
    answers: AnswerView[];
};

export type Totals = {
    talks: number;
    people: number;
    calls: number;
    visits: number;
    closed: number;
    handed: number;
    answered: number;
    emails: number;
};
export type Results = {
    from: string;
    to: string;
    now: Totals;
    before: Totals;
    days: (DayCount & { visits: number })[];
    /** All talks up to each day of the period, and of the period before. */
    growth: { day: string; now: number | null; before: number }[];
    /** Talks per hour of the day, 24 numbers. */
    hours: number[];
    questions: { question: string; n: number }[];
    /** How many messages the results service has read, and when the last one came. */
    read: { messages: number; at: string | null };
};
export type ActivityView = {
    id: string;
    topic: string;
    partition: number;
    offset: string;
    key: string;
    type: string;
    from: string;
    ms: number;
    at: string;
    data: unknown;
};
export type Scenes = {
    lag: { group: string; topic: string; read: number; written: number }[];
    dead: number;
    activity: ActivityView[];
};

/** Sent to the browser as it happens. `tags` are the lists that changed. */
export type LivePiece = {
    tags: LiveTag[];
    talkId?: string;
    toast?: { title: string; detail: string; href: string };
};
export type LiveTag =
    | "Home"
    | "People"
    | "Talks"
    | "Visits"
    | "Answers"
    | "Team"
    | "Notices"
    | "Finder"
    | "Scenes"
    | "Shop"
    | "Results";
