import { Controller, Get, Injectable, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { Me } from '../common/access.js';
import { Check } from '../common/problem.js';
import { WorkspaceService } from '../common/workspace.service.js';
import { LOCAL, MODELS } from '../core/plans.js';
import { addDays, at, dayOf } from '../core/time.js';
import { Agent, USAGE_KINDS, type User } from '../entities/index.js';
import { LibraryService } from '../library/library.service.js';
import type { UsageDay, UsageKind, UsageView } from '../views.js';

const Range = z.object({ days: z.coerce.number().pipe(z.union([z.literal(7), z.literal(30), z.literal(90)])).catch(30) });
const none = () => Object.fromEntries(USAGE_KINDS.map((k) => [k, 0])) as Record<UsageKind, number>;

@Injectable()
export class UsageService {
  constructor(
    private readonly db: DataSource,
    private readonly workspace: WorkspaceService,
    private readonly library: LibraryService,
  ) {}

  private async days(days: number) {
    const { timezone: tz } = await this.workspace.get();
    const today = dayOf(new Date(), tz);
    const list = Array.from({ length: days }, (_, i) => addDays(today, i - days + 1));
    const from = at(list[0], 0, tz);
    const rows = await this.db.query<{ day: string; kind: UsageKind; credits: number }[]>("SELECT to_char(at AT TIME ZONE $1, 'YYYY-MM-DD') AS day, kind, sum(credits)::int AS credits FROM usage WHERE at >= $2 GROUP BY 1, 2", [tz, from]);
    const out: UsageDay[] = list.map((day) => ({ day, ...none(), ...Object.fromEntries(rows.filter((r) => r.day === day).map((r) => [r.kind, r.credits])) }));
    return { list: out, from, before: at(addDays(list[0], -days), 0, tz) };
  }

  async view(me: User, days: number): Promise<UsageView> {
    const { list, from, before } = await this.days(days);
    const admin = me.role === 'ADMIN';
    const [counts, models, people, top, credits, storage, agents, limits, month] = await Promise.all([
      this.db.query<{ kind: UsageKind; now: number; before: number; credits: number }[]>('SELECT kind, count(*) FILTER (WHERE at >= $1)::int AS now, count(*) FILTER (WHERE at < $1)::int AS before, coalesce(sum(credits) FILTER (WHERE at < $1), 0)::int AS credits FROM usage WHERE at >= $2 GROUP BY 1', [from, before]),
      this.db.query<{ name: string; credits: number; count: number }[]>('SELECT model AS name, sum(credits)::int AS credits, count(*)::int AS count FROM usage WHERE at >= $1 GROUP BY 1 ORDER BY 2 DESC', [from]),
      // Who used how much is for admins. Everyone else sees their own line.
      this.db.query<{ name: string; credits: number; count: number }[]>('SELECT p.name, sum(u.credits)::int AS credits, count(*)::int AS count FROM usage u JOIN person p ON p.id = u.user_id WHERE u.at >= $1 AND ($2 OR p.id = $3) GROUP BY p.id ORDER BY 2 DESC LIMIT 12', [from, admin, me.id]),
      this.db.query<{ kind: UsageKind; name: string; href: string; credits: number; count: number }[]>(
        `SELECT u.kind, coalesce(c.title, a.name, d.title) AS name, CASE WHEN c.id IS NOT NULL THEN '/app/chats/' || c.id WHEN a.id IS NOT NULL THEN '/app/agents/' || a.id ELSE '/app/documents/' || d.id END AS href, sum(u.credits)::int AS credits, count(*)::int AS count
           FROM usage u LEFT JOIN chat c ON c.id::text = u.ref AND c.user_id = $2 LEFT JOIN agent a ON a.id::text = u.ref LEFT JOIN doc d ON d.id::text = u.ref
          WHERE u.at >= $1 AND coalesce(c.id, a.id, d.id) IS NOT NULL GROUP BY u.kind, c.id, a.id, d.id ORDER BY 4 DESC, 2 LIMIT 6`,
        [from, me.id],
      ),
      this.workspace.credits(),
      this.library.storage(),
      this.db.getRepository(Agent).countBy({ active: true }),
      this.workspace.limits(),
      this.workspace.month(),
    ]);
    const passed = Math.max(1, Number(month.today.slice(8)));
    const length = Math.round((month.to.getTime() - month.from.getTime()) / 86_400_000);
    const known = (id: string) => (id === LOCAL ? 'Gloam built-in' : (MODELS.find((m) => m.id === id)?.name ?? id));
    return {
      days: list, total: list.reduce((n, d) => n + USAGE_KINDS.reduce((s, k) => s + d[k], 0), 0), before: counts.reduce((n, c) => n + c.credits, 0),
      counts: Object.fromEntries(USAGE_KINDS.map((k) => [k, { now: counts.find((c) => c.kind === k)?.now ?? 0, before: counts.find((c) => c.kind === k)?.before ?? 0 }])) as UsageView['counts'],
      models: models.map((m) => ({ ...m, name: known(m.name) })), people, top, month: { ...credits, guess: Math.round((credits.used / passed) * length) }, storage, agents: { used: agents, limit: limits.agents },
    };
  }
  async csv(days: number) {
    const { list } = await this.days(days);
    return `day,${USAGE_KINDS.map((k) => k.toLowerCase()).join(',')}\n${list.map((d) => [d.day, ...USAGE_KINDS.map((k) => d[k])].join(',')).join('\n')}\n`;
  }
}

@Controller('usage')
export class UsageController {
  constructor(private readonly usage: UsageService) {}
  @Get() view(@Me() me: User, @Query(new Check(Range)) { days }: z.infer<typeof Range>) {
    return this.usage.view(me, days);
  }
  @Get('export') async csv(@Query(new Check(Range)) { days }: z.infer<typeof Range>, @Res() res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8').setHeader('Content-Disposition', `attachment; filename="gloam-usage-${days}-days.csv"`).send(await this.usage.csv(days));
  }
}
