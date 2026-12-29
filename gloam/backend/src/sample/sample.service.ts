import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { RunnerService } from '../agents/runner.service.js';
import { ChatsService } from '../chats/chats.service.js';
import { WorkspaceService } from '../common/workspace.service.js';
import { TEMPLATES } from '../core/agents.js';
import { toBlocks } from '../core/drafts.js';
import { recipe } from '../core/pictures.js';
import { LOCAL } from '../core/plans.js';
import { random } from '../core/random.js';
import { nextRun } from '../core/schedule.js';
import { hashPassword } from '../core/secrets.js';
import { addDays, at, DAY, dayOf, HOUR, isTimezone, MINUTE, weekday } from '../core/time.js';
import { Agent, Audit, Chat, Doc, DocVersion, Invite, LibraryFile, Mail, Memory, Message, Project, Run, Usage, User, Workspace } from '../entities/index.js';
import { look } from '../library/files.js';
import type { AgentKind, Prefs, Schedule, UsageKind } from '../views.js';
import { campaigns, CODE, GUIDE, launch, NOTES, prices, RETURNS, sales, tickets, VOICE } from './files.js';
import { MAILS } from './mails.js';

type Who = 'mira' | 'theo' | 'ada' | 'sam';
const PEOPLE: [Who, string, User['role'], Partial<Prefs>][] = [
  ['mira', 'Mira Castell', 'ADMIN', { welcomed: true, uses: ['numbers', 'writing', 'automation'] }],
  ['theo', 'Theo Lindqvist', 'ADMIN', { welcomed: true, tone: 'DIRECT', length: 'SHORT', accent: 'IRIS', uses: ['numbers', 'mail'] }],
  ['ada', 'Ada Moreau', 'MEMBER', { welcomed: true, tone: 'WARM', accent: 'EMBER', uses: ['writing', 'pictures'] }],
  // Has not seen the first steps yet, so they can be tried out.
  ['sam', 'Sam Okafor', 'MEMBER', {}],
];

/** Fills an empty installation with a small lamp studio, so there is something to look at. Only with SAMPLE_PASSWORD. */
@Injectable()
export class SampleService implements OnApplicationBootstrap {
  private readonly log = new Logger('Sample');
  constructor(
    private readonly db: DataSource,
    private readonly workspace: WorkspaceService,
    private readonly chats: ChatsService,
    private readonly runner: RunnerService,
  ) {}

  async onApplicationBootstrap() {
    const password = process.env.SAMPLE_PASSWORD;
    if (!password || (await this.workspace.find())) return;
    const wish = process.env.WORKSPACE_TIMEZONE || 'UTC';
    const tz = isTimezone(wish) ? wish : 'UTC';
    const began = Date.now();
    const made = await this.db.transaction((m) => this.fill(m, tz, password));
    this.workspace.forget();
    await this.talk(made.people, made.projects, made.files);
    for (const agent of made.agents) await this.work(agent);
    this.log.log(`Filled the workspace with sample data in ${Date.now() - began} ms`);
  }

  private async fill(m: EntityManager, tz: string, password: string) {
    const now = Date.now();
    const today = dayOf(new Date(now), tz);
    const ago = (hours: number) => new Date(now - hours * HOUR);
    await m.insert(Workspace, { id: 1, name: 'Northlight Studio', timezone: tz, sample: true, plan: 'PLUS', createdAt: ago(24 * 120) });
    const passwordHash = await hashPassword(password);
    const people = {} as Record<Who, User>;
    for (const [i, [key, name, role, prefs]] of PEOPLE.entries()) people[key] = await m.save(m.create(User, { name, role, prefs, email: `${key}@gloam.test`, passwordHash, createdAt: ago(24 * (120 - i * 9)), bellSeenAt: ago(20) }));
    await m.insert(Invite, { email: 'noor@gloam.test', role: 'MEMBER', tokenHash: 'sample-invite-without-a-link', invitedById: people.mira.id, expiresAt: new Date(now + 5 * DAY) });
    await m.insert(Memory, [['The financial year starts in January.', 900], ['I write reports on Monday morning, so I need numbers before 9:00.', 400], ['Call the lamps by their names: Halo, Ember, Tide and Moss.', 120]].map(([text, h]) => ({ userId: people.mira.id, text: String(text), at: ago(Number(h)) })));

    const project = (name: string, about: string, instructions: string, hue: number, hours: number) => m.save(m.create(Project, { name, about, instructions, hue, updatedAt: ago(hours) }));
    const projects = {
      launch: await project('Halo 2 launch', 'Everything for the new floor lamp, from the first box to launch day.', 'Use the brand voice. Give dates as day and month. Say who has to do something.', 28, 30),
      care: await project('Customer care', 'Letters, tickets and the returns policy.', 'Be kind and short. Never promise money back before Theo has agreed.', 158, 50),
      numbers: await project('Monthly numbers', 'Sales, campaigns and prices.', 'Compare with the target first, then with the month before.', 232, 26),
    };

    const files: Record<string, string> = {};
    const add = async (name: string, content: string, owner: Who, hours: number, projectId: string | null = null, starred = false) => {
      const { text, ...seen } = look(name, Buffer.from(content));
      files[name] = (await m.save(m.create(LibraryFile, { name, ...seen, text, readable: true, size: Buffer.byteLength(content), projectId, starred, ownerId: people[owner].id, createdAt: ago(hours + 60), updatedAt: ago(hours) }))).id;
    };
    await add('sales-by-region.csv', sales(today), 'theo', 26, projects.numbers.id, true);
    await add('support_tickets.csv', tickets(today), 'sam', 31, projects.care.id);
    await add('campaigns.csv', campaigns(today), 'ada', 75, projects.numbers.id);
    await add('price-list.csv', prices(), 'theo', 160, projects.numbers.id);
    await add('launch-notes.md', launch(today), 'ada', 22, projects.launch.id, true);
    await add('brand-voice.md', VOICE, 'ada', 410, projects.launch.id);
    await add('returns-policy.md', RETURNS, 'sam', 330, projects.care.id, true);
    await add('first-week.md', GUIDE, 'mira', 700);
    await add('halo_light.py', CODE, 'sam', 210, projects.launch.id);
    // Two for the tidy agent to find.
    await add('Copy of returns-policy (1).md', RETURNS, 'ada', 120);
    await add('final FINAL notes (2).md', NOTES, 'ada', 96);
    const pictures: [string, number, number, Partial<Parameters<typeof recipe>[2]>][] = [['A warm lamp behind fog in the evening', 4, 18, { form: 'ORB' }], ['Orange poppies in the morning', 11, 44, { form: 'BLOOM' }], ['Silk in lilac and peach', 23, 45, { form: 'RIBBON' }], ['Blue dunes at night', 8, 68, { form: 'DUNES' }], ['Glass in green and gold', 31, 90, { form: 'FACETS' }], ['Quiet winter sky over the sea', 5, 140, { form: 'HORIZON' }]];
    for (const [prompt, seed, hours, wish] of pictures) {
      const r = recipe(prompt, seed, wish);
      await m.insert(LibraryFile, { name: `${prompt}.png`, kind: 'IMAGE', mime: 'image/png', size: 0, recipe: r as never, note: `Drawn here, ${r.ratio}`, ownerId: people.ada.id, projectId: hours < 50 ? projects.launch.id : null, createdAt: ago(hours), updatedAt: ago(hours) });
    }

    await m.insert(Mail, MAILS.map(([hours, name, address, subject, body, done]) => ({ box: 'IN' as const, name, address, subject, body, at: ago(hours), label: done?.label ?? null, by: done?.by ?? null, read: !!done })));
    await m.insert(Mail, [
      { box: 'SENT', name: 'Jonas Weck', address: 'jonas.weck@mail.test', subject: 'Re: Which bulb for Ember?', body: 'Hello Jonas,\n\nthe Ember needs an E14 bulb with 5 watts, warm white.\n\nBest regards,\nSam', by: 'Sam Okafor', read: true, at: ago(26) },
      { box: 'SENT', name: 'Rafael Ortiz', address: 'rafael@ortiz-shops.test', subject: 'Re: More Moss night lights', body: 'Hello Rafael,\n\nwe send 80 Moss night lights tomorrow. They should reach you in three days.\n\nBest regards,\nTheo', by: 'Theo Lindqvist', read: true, at: ago(71) },
    ]);

    const plan = toBlocks(`# Halo 2 launch plan\nGoal: sell 600 lamps in the first 60 days, and have every shop ready on launch day.\n## This week\n- [x] Agree on the price: 460 dollars\n- [x] Order 200 boxes\n- [ ] Get the photos for the online shop\n- [ ] Ask the south shops about their shelves\n## Next\n- [ ] Write the letter to our 3,400 customers\n- [ ] Build one display lamp for each shop\n- [ ] Show the lamp to two architects in order to get really honest feedback\n## Launch day\n- The order page opens at 9:00.\n- Sam answers calls, Ada answers letters.\n> Risk: the photos are late. If they are not here in ten days, we open with drawings.`);
    const meeting = toBlocks(`# Studio meeting\n## What we decided\n- Halo 1 costs 350 dollars until it is sold out.\n- The care team decides up to 300 dollars alone.\n## To do\n- [x] Theo tells the shops about the new price\n- [ ] Sam counts the glass shades`);
    for (const [title, blocks, owner, projectId, hours] of [['Halo 2 launch plan', plan, 'ada', projects.launch.id, 21], ['Studio meeting', meeting, 'mira', null, 100]] as const) {
      const doc = await m.save(m.create(Doc, { title, blocks, version: 2, ownerId: people[owner].id, projectId, updatedAt: ago(hours), createdAt: ago(hours + 70) }));
      await m.insert(DocVersion, { docId: doc.id, version: 1, title, blocks: blocks.slice(0, 5), by: people[owner].name, note: 'First version', at: ago(hours + 70) });
      await m.insert(DocVersion, { docId: doc.id, version: 2, title, blocks, by: people[owner].name, at: ago(hours) });
    }

    const agent = (kind: AgentKind, owner: Who, schedule: Schedule, more: Partial<Agent> = {}) => {
      const active = more.active ?? true;
      return m.save(m.create(Agent, { kind, name: TEMPLATES[kind].name, about: TEMPLATES[kind].about, ownerId: people[owner].id, owner: people[owner], schedule, createdAt: ago(24 * 60), ...more, nextRunAt: active ? nextRun(schedule, new Date(now), tz) : null }));
    };
    const inbox = await agent('INBOX', 'mira', { every: 'DAY', at: '08:00', weekday: 1 });
    const report = await agent('REPORT', 'mira', { every: 'WEEK', at: '08:30', weekday: 1 }, { name: 'Sales report', fileId: files['sales-by-region.csv'] });
    const watch = await agent('WATCH', 'theo', { every: 'DAY', at: '07:30', weekday: 1 }, { fileId: files['sales-by-region.csv'], threshold: 12 });
    const tidy = await agent('TIDY', 'sam', { every: 'WEEK', at: '18:00', weekday: 5 });
    await agent('DIGEST', 'mira', { every: 'WEEK', at: '17:00', weekday: 5 }, { active: false });
    const ask = await agent('ASK', 'sam', { every: 'DAY', at: '16:00', weekday: 1 }, { name: 'Ticket check', about: 'Asks which topics take the longest.', instructions: 'What are the average hours by topic in the support tickets?', fileId: files['support_tickets.csv'] });

    await this.past(m, tz, today, people, [inbox, report, watch, tidy, ask]);
    return { people, projects, files, agents: [inbox, report, watch] };
  }

  /** Earlier runs, two months of credits and the log. */
  private async past(m: EntityManager, tz: string, today: string, people: Record<Who, User>, agents: Agent[]) {
    const r = random('past');
    const said: Record<AgentKind, () => string> = { INBOX: () => `Sorted ${r.int(5, 14)} letters, wrote ${r.int(1, 5)} answers`, REPORT: () => 'Wrote the report', WATCH: () => r.pick(['Nothing is more than 12% under target', 'South is 14% under target']), TIDY: () => r.pick(['The library is tidy', 'Found 1 copy and 0 unclear names. 1 of 1 approved']), DIGEST: () => 'Summed up 6 chats', ASK: () => 'Broken shade takes the longest' };
    const runs: Partial<Run>[] = [];
    const usage: Partial<Usage>[] = [];
    for (let i = 60; i >= 1; i--) {
      const day = addDays(today, -i);
      const free = [0, 6].includes(weekday(day));
      for (const a of agents) {
        if (a.schedule.every === 'WEEK' ? a.schedule.weekday !== weekday(day) : r.chance(0.08)) continue;
        const [h, min] = a.schedule.at.split(':').map(Number);
        const startedAt = at(day, h * 60 + min, tz);
        const failed = r.chance(0.03);
        const steps = TEMPLATES[a.kind].steps.map((name, s, all) => ({ name, tool: TEMPLATES[a.kind].tools[0], state: failed && s === all.length - 1 ? ('FAILED' as const) : ('DONE' as const), ms: r.int(4, 60) }));
        const ms = steps.reduce((n, s) => n + s.ms, 0);
        if (i <= 45) runs.push({ agentId: a.id, trigger: 'SCHEDULE', by: 'Schedule', state: failed ? 'FAILED' : 'DONE', summary: failed ? 'It stopped because of an error on the server.' : said[a.kind](), steps, startedAt, endedAt: new Date(startedAt.getTime() + ms), ms, credits: 1 });
        usage.push({ userId: a.ownerId, kind: 'AGENT', model: LOCAL, credits: r.int(1, 4), ref: a.id, at: startedAt });
      }
      const busy = (free ? 3 : 15) * (1 + (60 - i) / 70);
      for (let n = Math.round(busy * (0.6 + r.next() * 0.8)); n > 0; n--) {
        const kind = r.pick<UsageKind>(['CHAT', 'CHAT', 'CHAT', 'CHAT', 'DOC', 'IMAGE', 'IMAGE', 'VOICE']);
        usage.push({ userId: people[r.pick<Who>(['mira', 'mira', 'mira', 'theo', 'ada', 'ada', 'sam'])].id, kind, model: LOCAL, credits: kind === 'IMAGE' ? 2 : 1, ref: null, at: at(day, r.int(8 * 60, 19 * 60), tz) });
      }
    }
    await m.insert(Run, runs as never);
    for (let i = 0; i < usage.length; i += 500) await m.insert(Usage, usage.slice(i, i + 500) as never);
    const log: [number, Who, string, string][] = [[2880, 'mira', 'Started the workspace', 'Northlight Studio'], [2600, 'theo', 'Joined the workspace', ''], [2400, 'ada', 'Joined the workspace', ''], [2200, 'sam', 'Joined the workspace', ''], [1440, 'mira', 'Made an agent', 'Inbox triage'], [1439, 'mira', 'Made an agent', 'Sales report'], [330, 'sam', 'Added a file', 'returns-policy.md'], [71, 'theo', 'Answered a letter', 'Rafael Ortiz: More Moss night lights'], [48, 'mira', 'Paused an agent', 'Chat digest'], [26, 'theo', 'Added a file', 'sales-by-region.csv'], [25, 'mira', 'Invited a person', 'noor@gloam.test'], [22, 'ada', 'Added a file', 'launch-notes.md']];
    await m.insert(Audit, log.map(([h, who, action, detail]) => ({ actor: people[who].name, action, detail, at: new Date(Date.now() - h * HOUR) })));
  }

  /** The chats are real: each question goes through the engine, and only the time is moved back. */
  private async talk(people: Record<Who, User>, projects: Record<'launch' | 'care' | 'numbers', Project>, files: Record<string, string>) {
    type Talk = { who: Who; hours: number; asks: string[]; title?: string; file?: string; project?: Project; pinned?: boolean };
    const list: Talk[] = [
      { who: 'mira', hours: 1.2, title: 'Regions under target', asks: ['Which regions missed their target last quarter, and by how much?', 'Show revenue by month for the South'], file: 'sales-by-region.csv', project: projects.numbers, pinned: true },
      { who: 'mira', hours: 5, title: 'Broken Halo for a birthday', asks: ['What do we do when a lamp arrives broken?'], project: projects.care },
      { who: 'mira', hours: 23, title: 'Halo 2 in five sentences', asks: ['Summarize the launch notes'], file: 'launch-notes.md', project: projects.launch, pinned: true },
      { who: 'mira', hours: 27, title: 'Letter about the new price', asks: ['Write an email to the shops about the new price of Halo 1'], project: projects.launch },
      { who: 'mira', hours: 52, title: 'What takes the care team longest', asks: ['What are the average hours by topic in the support tickets?', 'And the average satisfaction score by topic?'], file: 'support_tickets.csv', project: projects.care },
      { who: 'mira', hours: 74, title: 'Pictures for the winter card', asks: ['Draw a picture of a lamp in a dark blue winter night'] },
      { who: 'mira', hours: 120, title: 'Campaigns over budget', asks: ['Which campaigns are over budget?'], file: 'campaigns.csv', project: projects.numbers },
      { who: 'mira', hours: 145, title: 'Discount for 12 pendants', asks: ['15% of 3,480'] },
      { who: 'theo', hours: 30, asks: ['Compare North and South by revenue'], file: 'sales-by-region.csv', project: projects.numbers },
      { who: 'ada', hours: 21, asks: ['How do we write about our lamps?'], project: projects.launch },
      { who: 'sam', hours: 50, asks: ['How many days does a customer have to send a lamp back?'], project: projects.care },
    ];
    await Promise.all(
      list.map(async (t) => {
        const me = people[t.who];
        let chatId: string | null = null;
        for (const [i, text] of t.asks.entries()) {
          const q = { text, fileIds: i === 0 && t.file ? [files[t.file]] : [], model: LOCAL, think: false, library: true, voice: false, projectId: t.project?.id ?? null };
          const ready = await this.chats.prepare(me, chatId, q);
          chatId = ready.chat.id;
          await this.chats.run(me, { ...ready, chat: await this.db.getRepository(Chat).findOneByOrFail({ id: chatId }) }, q, new AbortController().signal, () => undefined);
        }
        const end = Date.now() - t.hours * HOUR;
        await this.db.getRepository(Chat).update({ id: chatId! }, { updatedAt: new Date(end), createdAt: new Date(end - 10 * MINUTE), pinned: t.pinned ?? false, ...(t.title && { title: t.title }) });
        await this.db.getRepository(Message).query("UPDATE message SET at = $2::timestamptz - (($3 - seq) * interval '40 seconds') WHERE chat_id = $1", [chatId, new Date(end), t.asks.length * 2]);
        await this.db.getRepository(Usage).update({ ref: chatId! }, { at: new Date(end) });
      }),
    );
  }

  /** One real run each: the inbox agent waits for an answer, and the report is a real document. */
  private async work(agent: Agent) {
    const runs = this.db.getRepository(Run);
    const run = await runs.save(runs.create({ agentId: agent.id, trigger: 'SCHEDULE', by: 'Schedule', steps: [] }));
    await this.runner.work(agent, run);
  }
}
