import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { Me, Need } from '../common/access.js';
import { id, page, pick, search, text, whole } from '../common/fields.js';
import { Check, Uuid } from '../common/problem.js';
import { DENIAL_REASONS } from '../core/claims.js';
import type { User } from '../entities/index.js';
import { BillingService } from './billing.service.js';

const Filter = z.object({ show: z.enum(['action', 'draft', 'open', 'denied', 'paid', 'all']).catch('action'), q: search, page });
const Submit = z.object({ ids: z.array(id('a claim')).min(1, 'Pick at least one claim.').max(500, 'Pick at most 500 claims.') });
const Deny = z.object({ reason: pick(DENIAL_REASONS) });
const Appeal = z.object({ text: text('the text of the appeal', 4000) });
const Pay = z.object({ amountCents: whole('an amount', 1, 100_000_000), method: pick(['Bank transfer', 'Card', 'Cash', 'Check'] as const) });

@Controller('claims')
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly db: DataSource,
  ) {}

  @Need('claims') @Get() list(@Query(new Check(Filter)) f: z.infer<typeof Filter>) {
    return this.billing.list(f);
  }
  @Need('claims') @Get('summary') summary() {
    return this.billing.summary();
  }
  @Need('claims') @Get(':id') one(@Param('id', Uuid) key: string) {
    return this.billing.one(key);
  }
  @Need('claims', 'edit') @HttpCode(200) @Post('submit') async submit(@Me() me: User, @Body(new Check(Submit)) b: z.infer<typeof Submit>) {
    return { submitted: await this.db.transaction((m) => this.billing.submit(m, me, b.ids)) };
  }
  @Need('claims', 'edit') @HttpCode(200) @Post(':id/deny') deny(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(Deny)) b: z.infer<typeof Deny>) {
    return this.billing.deny(me, key, b.reason);
  }
  @Need('claims', 'edit') @HttpCode(200) @Post(':id/appeal') async appeal(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(Appeal)) b: z.infer<typeof Appeal>) {
    await this.db.transaction((m) => this.billing.appeal(m, me, key, b.text));
    return { ok: true };
  }
  @Need('claims', 'edit') @HttpCode(200) @Post(':id/pay') pay(@Me() me: User, @Param('id', Uuid) key: string, @Body(new Check(Pay)) b: z.infer<typeof Pay>) {
    return this.billing.pay(me, key, b.amountCents, b.method);
  }
}
