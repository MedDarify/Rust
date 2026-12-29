import { Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { Me, Need, Public } from '../common/access.js';
import { filterId, search } from '../common/fields.js';
import { Check } from '../common/problem.js';
import type { User } from '../entities/index.js';
import { OverviewService } from './overview.service.js';

const Where = z.object({ location: filterId });
const Days = z.object({ days: z.coerce.number().pipe(z.union([z.literal(7), z.literal(30), z.literal(90)])).catch(30) });
const Query_ = z.object({ q: search });

@Controller()
export class OverviewController {
  constructor(
    private readonly overview: OverviewService,
    private readonly db: DataSource,
  ) {}

  @Public() @Get('health') async health() {
    await this.db.query('SELECT 1');
    return { ok: true };
  }
  @Need('schedule') @Get('overview') get(@Me() me: User, @Query(new Check(Where)) q: z.infer<typeof Where>) {
    return this.overview.overview(me, q.location ?? null);
  }
  @Need('schedule') @Get('brief') brief(@Me() me: User) {
    return this.overview.brief(me);
  }
  @Need('reports') @Get('reports') reports(@Query(new Check(Days)) q: z.infer<typeof Days>) {
    return this.overview.reports(q.days);
  }
  @Get('search') search(@Me() me: User, @Query(new Check(Query_)) q: z.infer<typeof Query_>) {
    return this.overview.search(me, q.q);
  }
  @Get('bell') bell(@Me() me: User) {
    return this.overview.bell(me);
  }
  @HttpCode(200) @Post('bell') seen(@Me() me: User) {
    return this.overview.seen(me);
  }
}
