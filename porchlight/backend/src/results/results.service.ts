import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { addDays } from '../core/time.js';
import type { AskResults, DeskEvent } from '../shared/events.js';
import type { Results, Totals } from '../views.js';

/** Which numbers go up when this happens. */
export function tallies(e: DeskEvent): [what: string, n: number][] {
  switch (e.type) {
    case 'talk.started':
      return [['talks', 1], [`channel.${e.data.channel}`, 1], ...(e.data.closed ? [['closed', 1] as [string, number]] : [])];
    case 'talk.ended':
      return e.data.outcome === 'BOOKED' ? [] : [[e.data.outcome === 'HANDED' ? 'handed' : 'answered', 1]];
    case 'person.new':
      return [['people', 1]];
    case 'visit.booked':
      return [['visits', 1]];
    case 'emails.sent':
      return [['emails', e.data.n]];
    default:
      return [];
  }
}
const span = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

/** Counts what happens in the shop. It learns everything from Kafka, so the numbers could be counted again from the first message. */
@Injectable()
export class ResultsService {
  constructor(private readonly db: DataSource) {}

  async count(event: DeskEvent) {
    await this.db.transaction(async (m) => {
      const fresh = await m.query<unknown[]>('INSERT INTO results.counted (id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING id', [event.id]);
      if (!fresh.length) return;
      const { day, hour } = event.data;
      // Always in the same order, so two messages at the same moment do not wait for each other in a circle.
      for (const [what, n] of tallies(event).sort(([a], [b]) => a.localeCompare(b))) await m.query('INSERT INTO results.tally AS t (day, hour, what, n) VALUES ($1, $2, $3, $4) ON CONFLICT (day, hour, what) DO UPDATE SET n = t.n + excluded.n', [day, hour, what, n]);
      if (event.type === 'question.asked') await m.query('INSERT INTO results.question AS q (day, answer_id, question, n) VALUES ($1, $2, $3, 1) ON CONFLICT (day, answer_id) DO UPDATE SET n = q.n + 1, question = excluded.question', [day, event.data.answerId, event.data.question]);
    });
  }

  private async totals(from: string, to: string): Promise<Totals> {
    const rows = await this.db.query<{ what: string; n: number }[]>('SELECT what, sum(n)::int AS n FROM results.tally WHERE day BETWEEN $1 AND $2 GROUP BY what', [from, to]);
    const n = (what: string) => rows.find((r) => r.what === what)?.n ?? 0;
    return { talks: n('talks'), people: n('people'), calls: n('channel.PHONE'), visits: n('visits'), closed: n('closed'), handed: n('handed'), answered: n('answered'), emails: n('emails') };
  }
  private perDay(from: string, to: string) {
    return this.db.query<{ day: string; what: string; n: number }[]>(`SELECT day::text AS day, what, sum(n)::int AS n FROM results.tally WHERE day BETWEEN $1 AND $2 AND (what LIKE 'channel.%' OR what IN ('talks', 'visits')) GROUP BY day, what`, [from, to]);
  }

  async results({ from, to }: AskResults): Promise<Results> {
    const length = span(from, to);
    const [oldFrom, oldTo] = [addDays(from, -length), addDays(from, -1)];
    const [now, before, rows, old, hourRows, questions, [read]] = await Promise.all([
      this.totals(from, to),
      this.totals(oldFrom, oldTo),
      this.perDay(from, to),
      this.perDay(oldFrom, oldTo),
      this.db.query<{ hour: number; n: number }[]>(`SELECT hour, sum(n)::int AS n FROM results.tally WHERE day BETWEEN $1 AND $2 AND what = 'talks' GROUP BY hour`, [from, to]),
      this.db.query<{ question: string; n: number }[]>('SELECT max(question) AS question, sum(n)::int AS n FROM results.question WHERE day BETWEEN $1 AND $2 GROUP BY answer_id ORDER BY n DESC, question LIMIT 6', [from, to]),
      this.db.query<{ messages: number; at: Date | null }[]>('SELECT count(*)::int AS messages, max(at) AS at FROM results.counted'),
    ]);
    const get = (list: typeof rows, day: string, what: string) => list.find((r) => r.day === day && r.what === what)?.n ?? 0;
    const days = Array.from({ length }, (_, i) => addDays(from, i));
    let [sum, oldSum] = [0, 0];
    return {
      from, to, now, before,
      days: days.map((day) => ({ day, PHONE: get(rows, day, 'channel.PHONE'), CHAT: get(rows, day, 'channel.CHAT'), EMAIL: get(rows, day, 'channel.EMAIL'), visits: get(rows, day, 'visits') })),
      growth: days.map((day, i) => ({ day, now: (sum += get(rows, day, 'talks')), before: (oldSum += get(old, addDays(oldFrom, i), 'talks')) })),
      hours: Array.from({ length: 24 }, (_, hour) => hourRows.find((r) => r.hour === hour)?.n ?? 0),
      questions,
      read: { messages: read.messages, at: read.at && new Date(read.at).toISOString() },
    };
  }
}
